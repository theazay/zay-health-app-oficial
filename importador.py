# -*- coding: utf-8 -*-
"""
Zay Health — importador do export do app Saúde (histórico completo).

No iPhone: Saúde → foto do perfil → Exportar Todos os Dados de Saúde. Sai um
export.zip com:
  apple_health_export/export.xml           todos os registros (pode ter GBs)
  apple_health_export/workout-routes/*.gpx rotas de GPS dos treinos
  apple_health_export/electrocardiograms/*.csv  ECGs

O Health Auto Export cuida do dia a dia (ontem + hoje); este importador traz o
PASSADO. Como os dois convivem no mesmo banco sem bagunça:
- amostras do export entram com agrupamento "export" (amostra crua, uma por
  registro do HealthKit) — chave diferente das amostras "hours" do Health Auto
  Export, então uma nunca sobrescreve a outra; a interface escolhe qual usar;
- nomes de métrica no MESMO vocabulário do Health Auto Export (heart_rate,
  step_count...), para a interface juntar as duas fontes;
- trechos de sono usam a mesma chave dos trechos do Health Auto Export
  (início, fim, estágio, fonte): o mesmo trecho vindo dos dois lados vira um só;
- treinos do export não têm o UUID do HealthKit: ganham id "x:<hash>" e, se já
  existe um treino do Health Auto Export começando no mesmo minuto, ficam de
  fora (o do app é mais rico); ver banco_saude.gravar_lote.

Leitura em fluxo (iterparse + clear): memória constante mesmo com export de GBs.
O nome e a data de nascimento que vêm no cabeçalho dos CSVs de ECG e no
elemento <Me> NÃO são guardados.

Uso direto (com ou sem o servidor rodando):
  python importador.py C:\\caminho\\export.zip
"""
import csv
import hashlib
import io
import re
import shutil
import sys
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime
from pathlib import Path

import banco_saude
import ingestao

AGRUPAMENTO = "export"
TAMANHO_LOTE = 20000

# HKQuantityTypeIdentifier… → nome do Health Auto Export (o que não estiver
# aqui vira snake_case do identificador: nada é descartado)
NOMES = {
    "HeartRate": "heart_rate",
    "RestingHeartRate": "resting_heart_rate",
    "WalkingHeartRateAverage": "walking_heart_rate_average",
    "HeartRateVariabilitySDNN": "heart_rate_variability",
    "HeartRateRecoveryOneMinute": "cardio_recovery",
    "VO2Max": "vo2_max",
    "OxygenSaturation": "blood_oxygen_saturation",
    "RespiratoryRate": "respiratory_rate",
    "AppleSleepingWristTemperature": "apple_sleeping_wrist_temperature",
    "AppleSleepingBreathingDisturbances": "breathing_disturbances",
    "StepCount": "step_count",
    "DistanceWalkingRunning": "walking_running_distance",
    "DistanceCycling": "cycling_distance",
    "DistanceSwimming": "swimming_distance",
    "SwimmingStrokeCount": "swimming_stroke_count",
    "FlightsClimbed": "flights_climbed",
    "ActiveEnergyBurned": "active_energy",
    "BasalEnergyBurned": "basal_energy_burned",
    "AppleExerciseTime": "apple_exercise_time",
    "AppleMoveTime": "apple_move_time",
    "AppleStandTime": "apple_stand_time",
    "PhysicalEffort": "physical_effort",
    "TimeInDaylight": "time_in_daylight",
    "EnvironmentalAudioExposure": "environmental_audio_exposure",
    "HeadphoneAudioExposure": "headphone_audio_exposure",
    "WalkingSpeed": "walking_speed",
    "WalkingStepLength": "walking_step_length",
    "WalkingAsymmetryPercentage": "walking_asymmetry_percentage",
    "WalkingDoubleSupportPercentage": "walking_double_support_percentage",
    "AppleWalkingSteadiness": "walking_steadiness",
    "StairAscentSpeed": "stair_speed_up",
    "StairDescentSpeed": "stair_speed_down",
    "SixMinuteWalkTestDistance": "six_minute_walking_test_distance",
    "RunningPower": "running_power",
    "RunningSpeed": "running_speed",
    "RunningStrideLength": "running_stride_length",
    "RunningVerticalOscillation": "running_vertical_oscillation",
    "RunningGroundContactTime": "running_ground_contact_time",
    "CyclingPower": "cycling_power",
    "CyclingCadence": "cycling_cadence",
    "CyclingSpeed": "cycling_speed",
    "UnderwaterDepth": "underwater_depth",
    "WaterTemperature": "underwater_temperature",
    "BodyMass": "weight_body_mass",
    "BodyMassIndex": "body_mass_index",
    "BodyFatPercentage": "body_fat_percentage",
    "LeanBodyMass": "lean_body_mass",
    "Height": "height",
    "BloodPressureSystolic": "blood_pressure_systolic",
    "BloodPressureDiastolic": "blood_pressure_diastolic",
    "AtrialFibrillationBurden": "atrial_fibrillation_burden",
    "DietaryWater": "dietary_water",
    "DietaryEnergyConsumed": "dietary_energy",
    "DietaryCaffeine": "dietary_caffeine",
}
# o export guarda porcentagem como fração (0,97); o Health Auto Export manda 97
PORCENTAGENS = {"blood_oxygen_saturation", "walking_asymmetry_percentage",
                "walking_double_support_percentage", "body_fat_percentage",
                "walking_steadiness", "atrial_fibrillation_burden"}

ESTAGIOS_SONO = {
    "HKCategoryValueSleepAnalysisInBed": "In Bed",
    "HKCategoryValueSleepAnalysisAsleep": "Asleep",
    "HKCategoryValueSleepAnalysisAsleepUnspecified": "Asleep",
    "HKCategoryValueSleepAnalysisAwake": "Awake",
    "HKCategoryValueSleepAnalysisAsleepCore": "Core",
    "HKCategoryValueSleepAnalysisAsleepDeep": "Deep",
    "HKCategoryValueSleepAnalysisAsleepREM": "REM",
}

# HKWorkoutActivityType → código numérico (o mesmo "activityTypeCode" que o
# Health Auto Export manda): tipo de treino independente de idioma
CODIGOS_TREINO = {
    "AmericanFootball": 1, "Archery": 2, "AustralianFootball": 3, "Badminton": 4,
    "Baseball": 5, "Basketball": 6, "Bowling": 7, "Boxing": 8, "Climbing": 9,
    "Cricket": 10, "CrossTraining": 11, "Curling": 12, "Cycling": 13, "Dance": 14,
    "DanceInspiredTraining": 15, "Elliptical": 16, "EquestrianSports": 17, "Fencing": 18,
    "Fishing": 19, "FunctionalStrengthTraining": 20, "Golf": 21, "Gymnastics": 22,
    "Handball": 23, "Hiking": 24, "Hockey": 25, "Hunting": 26, "Lacrosse": 27,
    "MartialArts": 28, "MindAndBody": 29, "MixedMetabolicCardioTraining": 30,
    "PaddleSports": 31, "Play": 32, "PreparationAndRecovery": 33, "Racquetball": 34,
    "Rowing": 35, "Rugby": 36, "Running": 37, "Sailing": 38, "SkatingSports": 39,
    "SnowSports": 40, "Soccer": 41, "Softball": 42, "Squash": 43, "StairClimbing": 44,
    "SurfingSports": 45, "Swimming": 46, "TableTennis": 47, "Tennis": 48,
    "TrackAndField": 49, "TraditionalStrengthTraining": 50, "Volleyball": 51,
    "Walking": 52, "WaterFitness": 53, "WaterPolo": 54, "WaterSports": 55,
    "Wrestling": 56, "Yoga": 57, "Barre": 58, "CoreTraining": 59,
    "CrossCountrySkiing": 60, "DownhillSkiing": 61, "Flexibility": 62,
    "HighIntensityIntervalTraining": 63, "JumpRope": 64, "Kickboxing": 65, "Pilates": 66,
    "Snowboarding": 67, "Stairs": 68, "StepTraining": 69, "WheelchairWalkPace": 70,
    "WheelchairRunPace": 71, "TaiChi": 72, "MixedCardio": 73, "HandCycling": 74,
    "DiscSports": 75, "FitnessGaming": 76, "CardioDance": 77, "SocialDance": 78,
    "Pickleball": 79, "Cooldown": 80, "SwimBikeRun": 82, "Transition": 83,
    "UnderwaterDiving": 84, "Other": 3000,
}

_GPX = "{http://www.topografix.com/GPX/1/1}"


def _snake(nome):
    return re.sub(r"(?<!^)(?=[A-Z])", "_", nome).lower()


def _numero(v):
    return ingestao._numero(v)


def _segundos(inicio_utc, fim_utc):
    try:
        a = datetime.fromisoformat(inicio_utc)
        b = datetime.fromisoformat(fim_utc)
        return (b - a).total_seconds()
    except (TypeError, ValueError):
        return None


def _metadados(elem):
    return {m.get("key"): m.get("value") for m in elem.findall("MetadataEntry")
            if m.get("key")}


def _lote_vazio():
    return {"amostras": [], "sono_noites": [], "sono_segmentos": [], "treinos": [],
            "eventos": [], "avisos": []}


def _tamanho(lote):
    return sum(len(lote[k]) for k in ("amostras", "sono_segmentos", "treinos", "eventos"))


# ------------------------------------------------------------- registros -----

def _registro(elem, lote):
    tipo = elem.get("type") or ""
    ini_utc, ini_local = ingestao.ler_data(elem.get("startDate"))
    fim_utc, fim_local = ingestao.ler_data(elem.get("endDate"))
    if ini_utc is None:
        return
    fonte_original = elem.get("sourceName")
    fonte = ingestao.normalizar_fonte(fonte_original)
    valor_txt = elem.get("value")

    if tipo.startswith("HKQuantityTypeIdentifier"):
        curto = tipo[len("HKQuantityTypeIdentifier"):]
        nome = NOMES.get(curto) or _snake(curto)
        valor = _numero(valor_txt)
        unidade = elem.get("unit")
        if unidade == "Cal":                       # "Cal" do HealthKit = quilocaloria
            unidade = "kcal"
        if nome in PORCENTAGENS and valor is not None and unidade == "%":
            valor = round(valor * 100, 6)
        meta = _metadados(elem)
        lote["amostras"].append({
            "metrica": nome, "agrupamento": AGRUPAMENTO, "chave_tempo": ini_utc,
            "inicio_utc": ini_utc, "inicio_local": ini_local,
            "fim_utc": fim_utc or "", "fim_local": fim_local,
            "unidade": unidade, "valor": valor,
            "minimo": valor if nome == "heart_rate" else None,
            "media": valor if nome == "heart_rate" else None,
            "maximo": valor if nome == "heart_rate" else None,
            "fonte": fonte, "fonte_original": fonte_original,
            "extra": meta or None})
        return

    if tipo == "HKCategoryTypeIdentifierSleepAnalysis":
        estagio = ESTAGIOS_SONO.get(valor_txt, valor_txt or "desconhecido")
        seg = _segundos(ini_utc, fim_utc)
        lote["sono_segmentos"].append({
            "inicio_utc": ini_utc, "fim_utc": fim_utc or ini_utc, "estagio": estagio,
            "fonte": fonte, "inicio_local": ini_local, "fim_local": fim_local,
            "horas": None if seg is None else round(seg / 3600, 6), "extra": None})
        return

    if tipo == "HKCategoryTypeIdentifierAppleStandHour":
        lote["amostras"].append({
            "metrica": "apple_stand_hour", "agrupamento": AGRUPAMENTO, "chave_tempo": ini_utc,
            "inicio_utc": ini_utc, "inicio_local": ini_local, "fim_utc": fim_utc or "",
            "fim_local": fim_local, "unidade": "count",
            "valor": 1.0 if (valor_txt or "").endswith("Stood") else 0.0,
            "minimo": None, "media": None, "maximo": None,
            "fonte": fonte, "fonte_original": fonte_original, "extra": None})
        return

    # demais categorias (alertas de FC, atenção plena, lavagem das mãos, apneia...)
    curto = re.sub(r"^HK(CategoryTypeIdentifier|CorrelationTypeIdentifier|DataType)", "",
                   tipo) or tipo
    secao = _snake(curto)
    item = {"tipo": tipo, "start": elem.get("startDate"), "end": elem.get("endDate"),
            "value": valor_txt, "source": fonte_original}
    meta = _metadados(elem)
    if meta:
        item["metadata"] = meta
    resumo_valor = re.sub(r"^HKCategoryValue[A-Za-z]*?(?=[A-Z][a-z])", "", valor_txt or "")
    lote["eventos"].append({
        "secao": secao, "chave": f"k:{ini_utc}|{fim_utc or ''}|{fonte}|{valor_txt or ''}",
        "inicio_utc": ini_utc, "inicio_local": ini_local,
        "resumo": resumo_valor or None, "bruto": item})


# ---------------------------------------------------------------- treinos ----

def _rota(zf, caminho, raiz):
    """GPX do export → pontos no formato do Health Auto Export."""
    nome = (raiz + caminho.lstrip("/")) if caminho else None
    if not nome or nome not in zf.NameToInfo:
        return []
    pontos = []
    with zf.open(nome) as fh:
        for _, el in ET.iterparse(fh, events=("end",)):
            if el.tag != _GPX + "trkpt":
                continue
            p = {"latitude": _numero(el.get("lat")), "longitude": _numero(el.get("lon"))}
            ele = el.find(_GPX + "ele")
            if ele is not None:
                p["altitude"] = _numero(ele.text)
            t = el.find(_GPX + "time")
            if t is not None and t.text:
                p["timestamp"] = t.text
            ext = el.find(_GPX + "extensions")
            if ext is not None:
                for filho in ext:
                    chave = filho.tag.split("}")[-1]
                    if chave in ("speed", "course", "hAcc", "vAcc"):
                        p[{"hAcc": "horizontalAccuracy", "vAcc": "verticalAccuracy"}.get(
                            chave, chave)] = _numero(filho.text)
            pontos.append(p)
            el.clear()
    return pontos


def _treino(elem, zf, raiz):
    tipo = (elem.get("workoutActivityType") or "").replace("HKWorkoutActivityType", "")
    ini_utc, ini_local = ingestao.ler_data(elem.get("startDate"))
    fim_utc, _ = ingestao.ler_data(elem.get("endDate"))
    if ini_utc is None:
        return None
    fonte = elem.get("sourceName")

    duracao = _numero(elem.get("duration"))
    fator = {"min": 60, "hr": 3600, "s": 1}.get(elem.get("durationUnit") or "min", 60)
    duracao_s = duracao * fator if duracao is not None else _segundos(ini_utc, fim_utc)

    estat = {}
    for s in elem.iter("WorkoutStatistics"):
        t = (s.get("type") or "").replace("HKQuantityTypeIdentifier", "")
        if t and t not in estat:
            estat[t] = {k: s.get(k) for k in ("sum", "average", "minimum", "maximum", "unit")
                        if s.get(k) is not None}

    energia = energia_unid = None
    if "ActiveEnergyBurned" in estat:
        energia = _numero(estat["ActiveEnergyBurned"].get("sum"))
        energia_unid = estat["ActiveEnergyBurned"].get("unit")
    elif elem.get("totalEnergyBurned"):
        energia = _numero(elem.get("totalEnergyBurned"))
        energia_unid = elem.get("totalEnergyBurnedUnit")
    if energia_unid == "Cal":
        energia_unid = "kcal"

    distancia = distancia_unid = None
    for chave in ("DistanceWalkingRunning", "DistanceCycling", "DistanceSwimming",
                  "DistanceDownhillSnowSports", "DistanceWheelchair"):
        if chave in estat:
            distancia = _numero(estat[chave].get("sum"))
            distancia_unid = estat[chave].get("unit")
            break
    if distancia is None and elem.get("totalDistance"):
        distancia = _numero(elem.get("totalDistance"))
        distancia_unid = elem.get("totalDistanceUnit")

    fc = estat.get("HeartRate", {})
    meta = _metadados(elem)
    local = None
    if meta.get("HKIndoorWorkout") in ("0", "1"):
        local = "Indoor" if meta["HKIndoorWorkout"] == "1" else "Outdoor"

    rota = []
    for r in elem.iter("WorkoutRoute"):
        ref = r.find("FileReference")
        if ref is not None:
            rota += _rota(zf, ref.get("path"), raiz)

    bruto = {"origem": "export do app Saúde", "name": tipo, "start": elem.get("startDate"),
             "end": elem.get("endDate"), "duration": duracao_s, "source": fonte,
             "statistics": estat, "metadata": meta,
             "events": [{k: e.get(k) for k in ("type", "date", "duration", "durationUnit")
                         if e.get(k)} for e in elem.findall("WorkoutEvent")]}
    if rota:
        bruto["route"] = rota
    tid = "x:" + hashlib.sha1(f"{tipo}|{ini_utc}|{fim_utc}|{fonte}".encode()).hexdigest()
    return {"id": tid, "nome": tipo, "tipo_codigo": (str(CODIGOS_TREINO[tipo])
                                                    if tipo in CODIGOS_TREINO else tipo or None),
            "inicio_utc": ini_utc, "fim_utc": fim_utc, "inicio_local": ini_local,
            "duracao_s": duracao_s, "local": local,
            "energia": energia, "energia_unid": energia_unid,
            "distancia": distancia, "distancia_unid": distancia_unid,
            "fc_media": _numero(fc.get("average")), "fc_maxima": _numero(fc.get("maximum")),
            "pontos_rota": len(rota), "bruto": bruto}


def _resumo_atividade(elem):
    data = elem.get("dateComponents")
    if not data:
        return None
    item = {k: v for k, v in elem.attrib.items()}
    partes = []
    for chave, rotulo in (("activeEnergyBurned", "movimento"), ("appleExerciseTime", "exercício"),
                          ("appleStandHours", "em pé")):
        if elem.get(chave):
            partes.append(f"{rotulo}: {elem.get(chave)}")
    return {"secao": "activitySummary", "chave": f"k:{data}", "inicio_utc": data,
            "inicio_local": data, "resumo": " · ".join(partes) or None, "bruto": item}


# -------------------------------------------------------------------- ECG ----

def _ecg(zf, nome):
    """CSV de ECG do export. Cabeçalho pode vir traduzido: pega pela forma do
    valor (data, frequência), não pelo rótulo. Nome e nascimento são descartados."""
    with zf.open(nome) as fh:
        linhas = list(csv.reader(io.TextIOWrapper(fh, encoding="utf-8-sig", errors="replace")))
    cabecalho, amostras = [], []
    for linha in linhas:
        if not linha or not any(c.strip() for c in linha):
            continue
        if len(linha) == 1 and _numero(linha[0]) is not None:
            amostras.append(_numero(linha[0]))
        elif len(linha) >= 2:
            cabecalho.append((linha[0].strip(), linha[1].strip()))
    inicio = classificacao = frequencia = None
    for rotulo, valor in cabecalho:
        r = rotulo.lower()
        if inicio is None and re.match(r"\d{4}-\d{2}-\d{2} ", valor):
            inicio = valor
        elif frequencia is None and "hert" in valor.lower():
            frequencia = _numero(valor.split()[0])
        elif classificacao is None and ("classif" in r):
            classificacao = valor
    if inicio is None:
        return None
    ini_utc, ini_local = ingestao.ler_data(inicio)
    proibidos = ("name", "nome", "birth", "nascimento")
    bruto = {"origem": "export do app Saúde", "start": inicio, "classification": classificacao,
             "samplingFrequency": frequencia, "numberOfVoltageMeasurements": len(amostras),
             "cabecalho": {k: v for k, v in cabecalho
                           if not any(p in k.lower() for p in proibidos)},
             "voltageMeasurements": amostras, "source": "ECG"}
    resumo = " · ".join(p for p in (f"classification: {classificacao}" if classificacao else "",
                                    f"{len(amostras)} amostras") if p)
    return {"secao": "ecg", "chave": f"k:{ini_utc}|ECG", "inicio_utc": ini_utc,
            "inicio_local": ini_local, "resumo": resumo, "bruto": bruto}


# ---------------------------------------------------------------- leitura ----

def ler_export(caminho_zip, progresso=None):
    """Gera lotes (mesmo formato de ingestao.normalizar) lendo o zip em fluxo."""
    with zipfile.ZipFile(caminho_zip) as zf:
        xml = next((n for n in zf.namelist()
                    if n.endswith("export.xml") and not n.endswith("export_cda.xml")), None)
        if xml is None:
            raise ValueError("o zip não tem export.xml — é mesmo o 'Exportar Todos os "
                             "Dados de Saúde' do app Saúde?")
        raiz = xml[:-len("export.xml")]
        total = zf.getinfo(xml).file_size
        lote = _lote_vazio()
        lidos = 0
        with zf.open(xml) as fh:
            contador = _Contador(fh)
            pilha = 0
            raiz_xml = None
            for evento, elem in ET.iterparse(contador, events=("start", "end")):
                if evento == "start":
                    if raiz_xml is None:
                        raiz_xml = elem
                    pilha += 1
                    continue
                pilha -= 1
                if pilha != 1:                       # só filhos diretos de <HealthData>
                    continue
                tag = elem.tag
                if tag == "Record":
                    _registro(elem, lote)
                elif tag == "Workout":
                    t = _treino(elem, zf, raiz)
                    if t:
                        lote["treinos"].append(t)
                elif tag == "ActivitySummary":
                    r = _resumo_atividade(elem)
                    if r:
                        lote["eventos"].append(r)
                # <Me>, <ExportDate> e demais: ignorados (dados pessoais / sem uso)
                lidos += 1
                raiz_xml.clear()                     # memória constante
                if _tamanho(lote) >= TAMANHO_LOTE:
                    yield lote
                    lote = _lote_vazio()
                if progresso and lidos % 50000 == 0:
                    progresso(contador.lidos, total, lidos)
        for nome in zf.namelist():
            if "/electrocardiograms/" in nome and nome.lower().endswith(".csv"):
                e = _ecg(zf, nome)
                if e:
                    lote["eventos"].append(e)
        if progresso:
            progresso(total, total, lidos)
        yield lote


class _Contador(io.RawIOBase):
    """Embrulha o stream do zip contando bytes (para a barra de progresso)."""

    def __init__(self, fh):
        self._fh = fh
        self.lidos = 0

    def readable(self):
        return True

    def readinto(self, b):
        dados = self._fh.read(len(b))
        n = len(dados)
        b[:n] = dados
        self.lidos += n
        return n


def importar(caminho_zip, arq_banco, rid, trava=None, progresso=None):
    """Lê o export e grava lote a lote (cada lote numa transação, segurando a
    trava só durante a gravação — o receptor continua atendendo o iPhone)."""
    totais = {"amostras": 0, "segmentos_sono": 0, "treinos": 0, "eventos": 0}
    metricas = set()
    con = banco_saude.conectar(arq_banco)
    try:
        for lote in ler_export(caminho_zip, progresso):
            if trava:
                with trava:
                    banco_saude.gravar_lote(con, lote, rid)
            else:
                banco_saude.gravar_lote(con, lote, rid)
            totais["amostras"] += len(lote["amostras"])
            totais["segmentos_sono"] += len(lote["sono_segmentos"])
            totais["treinos"] += len(lote["treinos"])
            totais["eventos"] += len(lote["eventos"])
            metricas.update(a["metrica"] for a in lote["amostras"])
    finally:
        con.close()
    totais["metricas"] = len(metricas)
    totais["noites_sono"] = 0
    return totais


def sha256_arquivo(caminho):
    h = hashlib.sha256()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def registrar_e_importar(pasta_dados, arq_banco, caminho_zip, origem="importacao",
                         trava=None, progresso=None, sha=None, rid=None):
    """Guarda uma cópia do zip em dados/importacoes/ (é o bruto: o reprocessar
    refaz a partir dela), registra o recebimento e importa."""
    pasta_dados = Path(pasta_dados)
    destino_dir = pasta_dados / "importacoes"
    destino_dir.mkdir(parents=True, exist_ok=True)
    caminho_zip = Path(caminho_zip)
    sha = sha or sha256_arquivo(caminho_zip)
    con = banco_saude.conectar(arq_banco)
    try:
        if rid is None:
            anterior = banco_saude.recebimento_com_sha(con, sha)
            if anterior:
                return anterior, {"duplicado": True}
        if caminho_zip.parent.resolve() != destino_dir.resolve():
            destino = destino_dir / f"{datetime.now():%Y-%m-%d_%H%M%S}_{sha[:10]}_export.zip"
            shutil.copyfile(caminho_zip, destino)
            caminho_zip = destino
        relativo = caminho_zip.relative_to(pasta_dados).as_posix()
        if rid is None:
            rid = banco_saude.abrir_recebimento(
                con, datetime.now().isoformat(timespec="seconds"), relativo,
                caminho_zip.stat().st_size, sha, origem, {"tipo": "export do app Saúde"})
    finally:
        con.close()
    try:
        totais = importar(caminho_zip, arq_banco, rid, trava, progresso)
    except Exception as e:  # noqa: BLE001
        con = banco_saude.conectar(arq_banco)
        try:
            banco_saude.fechar_recebimento(con, rid, "erro", f"{type(e).__name__}: {e}")
        finally:
            con.close()
        raise
    con = banco_saude.conectar(arq_banco)
    try:
        banco_saude.fechar_recebimento(con, rid, "ok", None, totais)
    finally:
        con.close()
    return rid, totais


def main():
    if len(sys.argv) != 2:
        print("uso: python importador.py <caminho do export.zip>")
        return 2
    import servidor                                 # casa, config e pastas do app
    casa = servidor.pasta_casa()
    pasta_dados = casa / "dados"
    arq = Path(sys.argv[1])
    if not arq.is_file():
        print(f"arquivo não encontrado: {arq}")
        return 1

    def progresso(lidos, total, registros):
        pct = 100 * lidos / total if total else 100
        print(f"\r  {pct:5.1f}%  ·  {registros:,} registros lidos".replace(",", "."),
              end="", flush=True)

    import trava
    t_imp = trava.da_importacao(pasta_dados)
    if not t_imp.tomar():
        print("Outra importação ou um reprocessamento está rodando. Espere terminar.")
        return 1
    print(f"Importando {arq.name} para {pasta_dados} ...")
    try:
        rid, totais = registrar_e_importar(pasta_dados, pasta_dados / "saude.db", arq,
                                           progresso=progresso)
    finally:
        t_imp.soltar()
    print()
    if totais.get("duplicado"):
        print(f"Este export já foi importado (envio #{rid}).")
    else:
        print(f"Pronto (envio #{rid}): {totais}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
