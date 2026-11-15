<!-- Pesquisa de 14/11/2026 (8 agentes + verificador adversarial). Fonte das decisões do parser. Tags: [O] oficial, [S] secundária, [I] inferência. -->

# Health Auto Export (iOS): receiver spec for REST API, JSON, Export Version 2

This spec merges six independent research reports, dated 2026-11-14. It targets a Python standard-library receiver (`http.server` + `sqlite3`). The user wears an Apple Watch Ultra 2.

## 0. How to read this spec

**Confidence tags**
- **[O]** Official. Evidence from the HealthyApps Help Center, the developer's wiki, the developer's replies in issues, or HealthyApps' own repos.
- **[O\*]** Official, and re-fetched by the synthesizer on 2026-11-14 to settle a conflict between researchers. Every Help Center page fetched shows "Last updated: October 31, 2026".
- **[S]** Secondary. Real payloads posted in GitHub issues, or open-source receivers' code and fixtures.
- **[I]** Inferred. A researcher's conclusion from the evidence; no source states it.

**Rules**
- When official docs and real payloads disagree, the parser follows the official shape **and** tolerates the observed variant.
- Fields marked **UNKNOWN** must not be guessed. Capture a real POST first.
- Store every request's raw body so it can be replayed after the parser changes.

### Source keys (every tag below cites one of these)
| Key | URL |
|---|---|
| HC-format | https://help.healthyapps.dev/en/health-auto-export/export-format |
| HC-metrics | https://help.healthyapps.dev/en/health-auto-export/export-format/health-metrics |
| HC-workouts | https://help.healthyapps.dev/en/health-auto-export/export-format/workouts |
| HC-som | https://help.healthyapps.dev/en/health-auto-export/export-format/state-of-mind |
| HC-meds | https://help.healthyapps.dev/en/health-auto-export/export-format/medications |
| HC-symptoms | https://help.healthyapps.dev/en/health-auto-export/export-format/symptoms |
| HC-cycle | https://help.healthyapps.dev/en/health-auto-export/export-format/cycle-tracking |
| HC-ecg | https://help.healthyapps.dev/en/health-auto-export/export-format/ecg |
| HC-hrn | https://help.healthyapps.dev/en/health-auto-export/export-format/heart-rate-notifications |
| HC-rest | https://help.healthyapps.dev/en/health-auto-export/automations/rest-api |
| HC-auto | https://help.healthyapps.dev/en/health-auto-export/automations/ |
| HC-server | https://help.healthyapps.dev/en/health-auto-export/automations/server-connection/ |
| HC-manual | https://help.healthyapps.dev/en/health-auto-export/manual-export |
| HC-supported | https://help.healthyapps.dev/en/health-auto-export/getting-started/supported-data |
| HC-units | https://help.healthyapps.dev/en/health-auto-export/getting-started/unit-preferences |
| HC-sources | https://help.healthyapps.dev/en/health-auto-export/getting-started/source-preferences |
| HC-lang | https://help.healthyapps.dev/en/health-auto-export/getting-started/app-language |
| BLOG (archived, official) | http://web.archive.org/web/20250821080243/https://www.healthyapps.dev/blog/how-to-sync-apple-health-data-to-rest-api |
| WIKI-old (superseded 2026-08-27) | https://github.com/Lybron/health-auto-export/wiki/API-Export---JSON-Format/6a5dae2b56a69684b740469be7b86335370d6631 |
| WIKI-config | https://github.com/Lybron/health-auto-export/wiki/Configuration-&-Deep-Linking |
| HAE#N | https://github.com/Lybron/health-auto-export/issues/N (HAE-d#N = .../discussions/N) |
| SRV | https://github.com/HealthyApps/health-auto-export-server (files: server/src/models/{Metric,Workout,MetricName,IngestData,IngestResponse}.ts, server/src/app.ts, server/src/controllers/{metrics,ingester}.ts, README.md); SRV-PR7 = .../pull/7; SRV#21 = .../issues/21 |
| MCP-tcp / MCP-src | https://github.com/HealthyApps/health-auto-export-mcp-server/blob/main/docs/tcp-server.md and .../src/server.ts |
| irvin | https://github.com/irvinlim/apple-health-ingester/blob/43c6609b8e86c0267e44f1a74b6f8a8748f3164d/pkg/healthautoexport/types.go (and marshal_test.go, pkg/ingester/ingester.go); irvin#N = https://github.com/irvinlim/apple-health-ingester/issues/N |
| circa | https://github.com/gcotcheza/circa/blob/main/SPEC.md (and app/Services/Ingest/MetricCatalog.php, Handlers/SleepAnalysisHandler.php, HaeDate.php) |
| MaxAct | https://github.com/mswiatlo/MaxAct2/blob/HEAD/.claude/skills/maxact-development/references/hae-data-contract.md ; fixture: .../MaxActCore/Tests/Fixtures/mcp-workouts-kJ-countmin.json |
| bystrek | https://github.com/bystrek/bystrek/blob/HEAD/api/test/fixtures/health-auto-export.sample.ts |
| intake | https://github.com/mandalarigabriele/intake/blob/HEAD/apps/server/src/parsers/__fixtures__/health-auto-export.json |
| substrate | https://github.com/geoah/substrate/blob/main/internal/providertest/testdata/applehealth/delivery_5_sent_from_london.json |
| zdrow | https://github.com/Alchemication/zdrowskit/blob/main/src/http_ingest.py and .../http_ingest_server.py |
| RafalB | https://github.com/RafalB82/health-auto-export-api/blob/470c3c965b26f02af540ff969a47af958aa0561f/ (app/main.py, app/ingest.py, app/schemas.py, tests/test_dedup.py, README.md) |
| yammer | https://github.com/yammerjp/health-auto-export-go/blob/c9c528f406f91e17114d0de4405e87919632d76b/ (db.go, models.go, store.go) |
| javaidb | https://github.com/javaidb/apple-health-workout-dashboard/blob/0fe57041c5d44bffb5e39f5c086b23de80348751/app/ (db.py, ingest.py, normalize.py) |
| FreeReps | https://github.com/meltforce/FreeReps/blob/9b1a9cf3656baf0f978c180734c85911399d35bf/server/specs/hae-rest-api.md (and server/internal/ingest/health/units.go, server/internal/models/health.go, archive/DECISIONS.md, migrations 000019/000034) |
| healthdb | https://github.com/JeiKeiLim/health-db/blob/main/tests/fixtures/parse_everything/ (hr_notification.json, ecg_session.json) |
| lennon | https://github.com/lennondotw/healthkit-collector/blob/8bb0c2b7df5446635304ed45d4b41d05619c2fa8/sample/data.json |
| benmurrell | https://github.com/benmurrell/workouts-to-ical/blob/4dffa3bf2718468d6586c4c4a1b1298da571608e/test-data/workoutA.json |
| nixfred | https://github.com/nixfred/apple-health-dashboard/blob/7255b4ce4fc6de8d935f2c478b454c76c35753df/server.ts |
| philf90 | https://github.com/philf90/HA-Training/blob/c5af1752d9230dd08cd439ef4a50ba475e5d363c/custom_components/ha_training/parser.py |
| Airbloomer | https://github.com/Airbloomer/health-mcp/blob/63efcc83a684f9389d913cc55749124920bf78f2/docs/api.md |
| pocket | https://github.com/abjelosevic88/pocket-homelab-health/blob/abbb596a3e0adfebebf0e5945ef87d6cfdaed8e1/internal/ingest/hae.go |
| FEEI | https://github.com/FeeiCN/FEEI.CN/blob/main/scripts/health_daily_v4.mjs |
| tdeemon | https://github.com/tdeemon/tdeemon/blob/019e187bcbf49a8b04ff62333744866aa53046d4/internal/ingest/testdata/hae/unsummarized-sleep.json |
| oboleto | https://github.com/oboleto/hass-health-auto-export/blob/4b3d902abaf3149001143f6a58d4afda967e51de/ |
| benniblau | https://github.com/benniblau/health-mcp/blob/62eaeb9a2b33509d628ce5ed52967339262d9039/CLAUDE.md |
| ATS | https://developer.apple.com/documentation/bundleresources/information-property-list/nsapptransportsecurity/nsallowslocalnetworking |

---

## 1. Transport

### 1.1 Method, URL and network
- **Method.** Always `POST`. [O\* HC-rest: "endpoint that accepts HTTP POST requests"; O BLOG: "All requests are sent as POST requests."]
- **Reachable URL.** The URL must be reachable from the iPhone. Use the server's network address, not `localhost`. [O HC-rest]
- **http and https.** Both are allowed. [O WIKI-config]
  - HealthyApps' own server README tells users to set `http://your-computer-ip:3001/api/data`. [O SRV README]
  - The Help Center's Home Assistant page uses `http://homeassistant.local:8123`. [O]
  - The FAQ recommends HTTPS "when available" but does not require it. [O]
- **Plain-http user report.** One user's exported config has `"urlString": "http://REDACTED:8421/v1/health"`, with 4 to 8 pushes a day on iOS 26.6 / app 9.0.15. The host is redacted. [S HAE#61]
- **ATS risk.** Since iOS 17, ATS blocks plain-http connections to *IP addresses* by default. `.local` and unqualified names stay allowed. `http://192.168.x.x:port` therefore works only if the app's Info.plist has an ATS exception. Nobody inspected the plist. The official instruction to use `http://<computer-ip>:3001` suggests it has one. [I ATS]
  - Fallbacks: `http://<host>.local:<port>`, or HTTPS with a certificate the iPhone trusts. [I]
- **Local Network permission.** iOS Local Network permission is documented only for the Server (MCP) feature. It may also be needed for REST to a LAN address: Settings → Privacy & Security → Local Network → Health Auto Export. [I HC-server]

### 1.2 Request headers
| Header | Meaning | Observed values / notes | Src |
|---|---|---|---|
| `Content-Type` | Set by the app for the chosen format; not configurable | `application/json`, with no charset in captures | [O\* HC-rest; O WIKI-config; S substrate] |
| `automation-name` | Automation name | free text | [O\* HC-rest] |
| `automation-id` | Automation identifier | Uppercase UUID. Constant across runs of one automation. | [O\* HC-rest; S substrate, HAE#77] |
| `automation-aggregation` | Selected time grouping | `days`, `minutes`, `seconds`, `hours` (substrate); `Days`, `Minutes`, `Default` (zdrow); `Hours` (HAE#77). Build 20261023.1 sends `Default` for every Workouts automation. | [O\* HC-rest; S substrate, zdrow, HAE#77] |
| `automation-period` | Selected date range | `Default`, `Since Last Sync`, `Today`, `Yesterday`, `Previous 7 Days`. Shows the automation's *configured* range even on a Manual Upload of fixed dates. | [O\* HC-rest; S HAE#77, substrate] |
| `session-id` | Request identifier | Uppercase UUID. Different on **every** request, including the parts of one batched run. | [O\* HC-rest; S HAE#77, substrate] |
| `Content-Length` | – | Present in captures | [S substrate, zdrow] |
| `User-Agent` | – | `Health%20Auto%20Export/10.0.3 CFNetwork/3860.100.1 Darwin/27.0.0` | [S substrate] |
| user-defined | Static key/value pairs ("Each header needs both a key and value") | e.g. `Authorization: Bearer <token>`. The official server uses `api-key: sk-...`; other receivers use `X-API-Key`. A deep link can preset them: `com.HealthExport://automation?url=...&headers=Key,Value`. | [O HC-rest; O SRV app.ts; S HAE#61; O WIKI-config] |

Header gotchas:
- In app 8.1.15 the `automation-period` and `automation-aggregation` headers were swapped. Fixed in Dec 2024. [O HAE#26]
- Compare header values case-insensitively and treat them as informational only. [S zdrow; I]
- No header carries a part number, a part total, an export-run id or the export version. Feature request HAE#77 asks for them and has no reply. [O\* HC-rest table; S HAE#77]

### 1.3 Body framing and size
- **Content-Length.** The app sends `Content-Length`; no chunked encoding has been seen. zdrowskit's stdlib `ThreadingHTTPServer` rejects a missing or zero Content-Length with 411, reads exactly that many bytes, and works with the app (behind an HTTPS tunnel). [S zdrow] Whether this holds with Batch Requests on is unverified, so answer 411 and log it if Content-Length is missing. [I]
- **Body size.** Allow large bodies.

  | Reference | Size | Src |
  |---|---|---|
  | Official server body limit | `express.json({limit:'200mb'})` | [O SRV app.ts] |
  | One day plus an 88-minute GPS ride | about 1.3 MB | [S RafalB README] |
  | Training days | up to about 100 MB of raw JSON; gzip saves about 84.5% | [S RafalB README] |
  | Largest push in another receiver | about 1.5 MB | [S nixfred] |
  | One 30-second ECG | about 1.18 MB | [S HAE#69] |
  | One workout at Seconds grouping | 0.5–2.4 MB | [S HAE#78] |

  irvinlim moved from a 5 s to a 60 s read/write timeout after backfills were dropped. [S irvin#28]
- **Key order.** The JSON is not byte-reproducible: five sends of the same day produced five SHA-256 hashes, and one hash after sorting keys. Deduplicate on `json.dumps(obj, sort_keys=True)` or on natural keys, never on the raw bytes. [S HAE#77, javaidb]
- **Character escaping.** `"count\/min"` (escaped slash) is normal JSON. [S lennon] Strings can contain U+2019, U+00A0 and `·` (as in `kcal/hr·kg`). [S HAE#78, circa; O HC-workouts]

### 1.4 Batch Requests
- JSON only. It sends one export across multiple requests, and "the receiving service must handle each request separately". [O\* HC-rest]
- Observed split: one request per day, parts 1–2 s apart. [S HAE#77]
- Airbloomer warns that batching can split one metric-day across requests. [S Airbloomer]
- Assume each request is a complete `{"data":{...}}` envelope. [I] Whether one record can span requests is undocumented. → Make every request idempotent on its own.

### 1.5 Response, retries and timing
- **Response codes.** The docs do not cover them. [O\* HC-rest]
  - 200 is used by the official server and by zdrowskit's capture endpoint; 202 by zdrowskit in production; 207 by the official server on partial failure. [O SRV ingester.ts; S zdrow]
  - 422, 500 and 503 show as failures in the app. [S zdrow, HAE#77]
  - → Reply **200** with a small JSON body. [I]
- **No retries.** A failed part (500, 503 with `Retry-After: 30`, or no answer within about 60 s) is skipped and not re-sent in that run. `Retry-After` is ignored. [S HAE#77]
- **Request Timeout.** User-configurable; the default is unknown. [O\* HC-rest] One config has `"requestTimeout": 43200` (unit unverified). [S HAE#61] A 60 s timeout was observed. [S HAE#77]
- **iOS background budget.** Background runs must finish in about 30 s or iOS kills them. Runs read health data only while the iPhone is unlocked, and the configured frequency is not guaranteed. [O HAE#56, developer]
- → **Design.** Read the body, write it to sqlite or disk, commit, reply 200 fast, and parse afterwards. [I; S irvin async queue, RafalB gzip raw store]

### 1.6 Date range semantics and data-loss traps
- **Date range options.** [O\* HC-rest]
  - `Default`: the previous day and today up to the run time.
  - `Since Last Sync`: since the previous sync up to the run time.
  - `Today`: today up to the run time.
  - `Yesterday`: the previous full day.
  - `Previous 7 Days`: the previous seven full days.
- **Since Last Sync traps.**
  - It permanently misses back-dated samples. Apple Watch writes `resting_heart_rate` about 11 h after its 00:0x timestamp, and the metric key never appears. A `Today` window on the same automation delivers it. [S HAE#61]
  - Backfills from third-party apps are never re-sent. [S HAE#56] Manual export also skipped data the app considered "already exported". [S HAE#56 comment]
  - What happens to the cursor after a failed part is undocumented. The old blog says "after the last successful sync". [O BLOG]
- **Summarized + Since Last Sync.**
  - Buckets start at the previous sync instant (e.g. 16:30:53), not on the hour.
  - The trailing partial bucket is re-sent later with a larger value.
  - The sleep record for a night is re-sent cut to the window and shrinks: 7.02 h, then 3.64 h, then 1.24 h. [S circa]
- → Prefer `Default` (or `Previous 7 Days`) with idempotent upserts. Re-sent overlap is normal. [S HAE#61; O HC-rest definition]
- **Backfill and checks.**
  - Manual Upload: open the automation → Export Existing Data → Manual Upload → Start/End → Begin Export. [O HC-auto]
  - Activity Logs: open the automation → View Activity Logs. Warnings do not prove the run succeeded. [O HC-auto]

### 1.7 Not part of REST
The "Server" feature is the reverse direction: the iPhone hosts an MCP server on port 9000 (HTTP `/mcp` or raw TCP JSON-RPC). It is unrelated to REST pushes, and its metric filter vocabulary differs from export names. [O HC-server, MCP-tcp]

---

## 2. Envelope

```json
{"data": {"metrics": [], "workouts": [], "stateOfMind": [], "medications": [], "symptoms": [], "cycleTracking": [], "ecg": [], "heartRateNotifications": []}}
```
- **Keys.** `data` is the only top-level key. All eight arrays are optional: "An export may include only the selected data types that have data." [O HC-format]
- **One Data Type per REST automation.** Health Metrics, Workouts, Symptoms, ECG, Heart Rate Notifications, State of Mind, Cycle Tracking or Medications. Each POST therefore normally carries one array. Route on whichever key is present. [O HC-rest; S zdrow]
  - Whether the other arrays arrive as empty lists is undocumented. A v1 manual capture had `"symptoms": []` and `"metrics": []`. [S benmurrell] → Accept missing arrays, empty arrays and extra arrays.
- **Version marker.** None in the body or the headers. [I HC-format, HC-rest] Detect v2 workouts by the presence of `id`; javaidb rejects workouts without one as "Export Version 2 is required". [S javaidb]
- **Missing data.** A metric with no data was observed to be *omitted*, with no empty `data` array. [S HAE#61] An old fixture had a metric with empty data. [S] → Accept both.
- **Absent vs null.** Optional fields are absent, not null. [S MaxAct; O HC-meds] One old fixture had `"date": null` on a sleep segment, so tolerate null. [S irvin]
- **Unknown keys.** Keep them in a raw JSON column. Never fail the request because of them. [S MaxAct, RafalB; I]

---

## 3. Dates and time zones

| Where | Encoding | Example | Src |
|---|---|---|---|
| Almost every date field | `yyyy-MM-dd HH:mm:ss Z` | `2024-02-06 14:30:00 -0800` | [O HC-format] |
| `stateOfMind[].start/end` | ISO 8601. Only seen with `Z` and no fraction. | `2024-02-06T22:00:00Z` | [O HC-format, HC-som; S HAE#69] |
| `ecg[].voltageMeasurements[].date` | Unix epoch seconds, float | `1707258600.001953125` | [O HC-ecg] |
| `heartRateNotifications[].heartRateData[].start/end` | Unix epoch seconds, number (float in practice) | `1371271761.7805462` | [O\* HC-hrn; S HAE#68] |
| HRV beat-to-beat readings | epoch; keys **UNKNOWN** | – | [O\* HC-metrics] |
| Summarized sleep `date` (legacy) | `yyyy-MM-dd` | `2024-02-06` | [O WIKI-old; S FreeReps, oboleto (synthetic)] |
| Phone in 12-hour mode | `yyyy-MM-dd h:mm:ss<U+202F>am Z` | `2024-09-21 7:57:00 am +1000` | [S irvin#24, irvin] |

- **Epoch base.** The epoch is Unix 1970, not Apple's 2001 reference. On 42 of 42 real ECG sessions the first voltage matched the session start within 2 s. [S healthdb] A second researcher kept this open because the issue samples were date-shifted.
- **String length.** In 24-hour mode the strings are always 25 characters (27,112 points checked). The offset is what tells apart the two 01:xx/02:xx hours on a DST fall-back night, so never drop it. [S circa]
- **Which time zone.** The offset seems to be the phone's time zone *at export time*. Workout start/end use the phone's current time zone. [S MaxAct] The same day exported from London (+0100) and from Athens (+0300) had different daily totals. [S substrate] No official statement exists (open question).
- **Storage.** Store the UTC instant plus the original offset in minutes. Derive the local day from the value's own offset, never from the server's time zone. [I; S javaidb, yammer]
- **Mitigation.** Set the iPhone to 24-hour time. [S irvin#24]

```python
from datetime import datetime, timezone
def parse_hae_date(v):
    if v is None or v == "": return None
    if isinstance(v, (int, float)): return datetime.fromtimestamp(v, tz=timezone.utc)   # epoch seconds
    s = v.replace(" ", " ").strip()
    for fmt in ("%Y-%m-%d %H:%M:%S %z", "%Y-%m-%d %I:%M:%S %p %z"):
        try: return datetime.strptime(s, fmt)
        except ValueError: pass
    if len(s) == 10: return datetime.strptime(s, "%Y-%m-%d")      # legacy date-only sleep 'date' (naive!)
    return datetime.fromisoformat(s)                               # ISO 8601; 'Z' accepted on Python 3.11+
```
[I, from O HC-format plus S irvin, javaidb]

---

## 4. `data.metrics`

### 4.1 Metric object
`{"name": String (snake_case), "units": String, "data": [point, ...]}` [O HC-metrics]
- **Units.** `units` lives on the metric object, not on each point. The official server takes units from the parent. [O SRV Metric.ts]
  - Units follow Unit Preferences (metric/imperial plus per-metric overrides). `Localize Units` changes the labels. → Keep Localize Units off and store `units` as received. [O HC-units, HC-workouts]
- **Names.** Store `name` exactly as received. Never key logic on a hard-coded list (see 4.4).

### 4.2 Point shape classes
Dispatch on the keys a point has, not on the metric name.

**G: generic quantity.** Most metrics.
- Keys: `qty` Number, `date` String, `source` String ("when available"). [O\* HC-metrics]
- `start` / `end` appear only in the special examples (BP, glucose, insulin, nutrition, handwashing, toothbrushing, sleep segments). The page does not describe them for generic points. → Treat them as optional on any metric. [O\* HC-metrics]
- The official server models an optional `metadata` Record<string,string> on every point. The Help Center does not mention it. [O SRV Metric.ts; O\* HC-metrics]
- `qty` occasionally arrives as a numeric string, and `units` as a number (only RafalB reports this). → Coerce. [S RafalB]
- With Summarize Data off, cumulative metrics (e.g. `step_count`) arrive as many fractional per-sample values (e.g. `1.5661734416503`) that can repeat. Sum them for totals. [S HAE#37]

**HR: `heart_rate`.**
- Keys: `date`, **`Min`**, **`Avg`**, **`Max`** (capitalized), `source`. No `qty`. Units `count/min`. [O HC-metrics]
- `bpm` also occurs. [S FreeReps]
- Unsummarized: one point per sample, Min == Avg == Max, date in whole seconds. [S HAE#78, lennon, HAE-d#8]
- The `source` key was missing on HAE 10.0.4 / iOS 27: `{"Max": 74, "date": "2026-10-15 08:45:47 +0200", "Min": 74, "Avg": 74}`. [S HAE#78]

**BP: `blood_pressure`.** Keys: `date`, `start`, `end`, `systolic`, `diastolic`, `source`. Units `mmHg`. When summarized, each value is the average of the readings in the group. [O HC-metrics]

**SLP-AGG: `sleep_analysis`, Summarize Data ON.** Units `hr`, one point per day.
- Keys: `date`, `totalSleep`, `asleep`, `core`, `deep`, `rem`, `sleepStart`, `sleepEnd`, `inBed`, `inBedStart`, `inBedEnd`, `awake`, `source`. [O\* HC-metrics]
- Durations are hours. `totalSleep = asleep + core + deep + rem`. `asleep` is sleep with no recorded stage. JSON keeps one entry per day even with a coarser time group. [O HC-metrics]
- **`date` varies.** Accept all three forms. Use `sleepEnd`'s local date as the "night" key if `date` is odd. [I]
  - Help Center example: local midnight of the wake-up day, `"2024-02-06 00:00:00 -0800"`. The page does not define what `date` means. [O\*]
  - A 2026 receiver saw local midnight in all 108 records. [S circa]
  - A real Feb 2025 payload had `"2025-02-02 05:30:30 -0800"`. A real 2023 payload had `"2023-01-31 02:44:02 +0800"`. [S HAE-d#24, irvin]
  - Legacy and third-party specs use date-only `yyyy-MM-dd`. [O WIKI-old; S FreeReps]
- **Treat every key as optional.** The key set changed across versions. [O HAE#38; S irvin#20, HAE-d#24]
  - Before 6.6.2: `sleepSource` / `inBedSource`, no stages.
  - 6.6.2 added `source` and the stages.
  - 8.2.12 dropped `inBedStart` / `inBedEnd`; 8.2.14 restored them. The official server crashed on this.
  - A Feb 2025 payload had no `totalSleep`.
- **Apple Watch.** `inBed` = 0 and `asleep` = 0. Only core/deep/rem/awake are filled, and inBedStart/inBedEnd are still set. [S circa, HAE-d#24]
- **Multiple sources** are joined with `|`. [S irvin]
- Other receivers' fixes:
  - nixfred drops InBed/Asleep windows nested inside a longer one, and notes that a late nap can be filed under the next day. [S nixfred]
  - One receiver caps implausible values (total > 12 h, phase > 8 h). [S yammer, per researcher]

**SLP-SEG: `sleep_analysis`, Summarize Data OFF.** One point per segment.
- Keys: `date`, `start`, `end`, `startDate`, `endDate`, `qty` (hours), `value`, `source`. `date`, `start` and `startDate` hold the segment start; `end` and `endDate` hold the segment end. [O\* HC-metrics]
- `value` ∈ `Awake`, `Asleep` (uncategorized), `In Bed`, `Core`, `REM`, `Deep`, `Unspecified`. [O\* HC-metrics]
- Variants: an old fixture had `"date": null`, and synthetic fixtures carry only startDate/endDate. → Read start time as `startDate` → `start` → `date`. [S irvin, tdeemon]
- **Hidden flag `aggregateSleep`.** It lives in the automation config, separate from `aggregateData` (Summarize Data). In an all-metrics automation with Summarize off it stayed `true`, and Apple Watch segments were dropped. Workaround: a dedicated automation with only Sleep Analysis and summarization off. [S HAE#51, HAE-d#24]

**QQ: quantity plus qualifier.** All from [O HC-metrics] unless noted.

| Metric | Units | Keys | Qualifier / notes |
|---|---|---|---|
| `blood_glucose` | e.g. `mg/dL` | `date`, `start`, `end`, `qty`, `source`, `mealTime` | `mealTime` ∈ `Before Meal`, `After Meal`, `Unspecified` |
| `insulin_delivery` | `IU` | `date`, `start`, `end`, `qty`, `source`, `reason` | `reason` ∈ `Bolus`, `Basal`; summed when summarized |
| `handwashing` | `s` | `date`, `start`, `end`, `qty`, `source`, `value` | `value` = `Completed` if longer than 20 s, else `Incomplete` [O\*]; the legacy wiki said `Complete` [O WIKI-old], so accept both. Averaged when summarized. |
| `toothbrushing` | `s` | same as handwashing | `Completed` if at least 2 min, else `Incomplete`. Averaged when summarized. |
| Nutrition (`dietary_energy`, `carbohydrates`, …) | e.g. `kcal` | `date`, `start`, `end`, `qty`, `source`, `foodType` | `foodType` (optional) appears only with Summarize off |

**SEX: `sexual_activity`.**
- Units `count`. No `qty`. Count keys with spaces: `"Unspecified"`, `"Protection Used"`, `"Protection Not Used"`, plus `date` and `source`. Counted per calendar day. [O HC-metrics]
- `date` is always local midnight, even at the finest grouping. Exact event times exist only in `cycleTracking`. [S HAE#72]
- The legacy wiki said these points carry no `source`. [O WIKI-old]

**HRV: `heart_rate_variability`.**
- Generic `qty` in ms (SDNN). [O HC-metrics; S SRV#21]
- With Summarize off (JSON, v9.0.13+), points may also carry beat-to-beat readings. They need Heartbeat Series read access and use epoch timestamps. Their **key names are UNKNOWN**. [O\* HC-metrics; O HAE#53]
- A 9.0.15 user still saw only 1-minute SDNN windows. [O HAE#53]
- → Keep every unrecognized key raw.

**Dispatch order** (design [I], adapted from [S RafalB, irvin]):
1. Has `Min`, `Avg` or `Max` → HR.
2. Has `systolic` → BP.
3. `sleep_analysis` with any of `totalSleep`, `sleepStart`, `inBedStart` or `sleepSource` → SLP-AGG. Do **not** decide by the presence of `source`: a key-light probe misclassified points once `source` was added. [S irvin]
4. `sleep_analysis` with `startDate`, or with a string `value` → SLP-SEG.
5. Has numeric `Protection Used`, `Protection Not Used` or `Unspecified` keys → SEX.
6. Has `qty` → G, keeping `mealTime`, `reason`, `value` and `foodType` as qualifier columns. Handwashing and toothbrushing also have `value` + `qty`, so rule 4 must be limited to sleep.
7. Otherwise → store raw, count as unknown, never fail the request. [S RafalB]

### 4.3 Summarize Data and Time Grouping
- **Summarize ON** combines readings into Time Grouping buckets using each metric's own summary: steps totaled, weight averaged, BP averaged, handwashing/toothbrushing averaged, insulin summed, sexual activity counted per day, sleep summarized per day. [O\* HC-rest; O HC-metrics]
- **Summarize OFF** gives individual readings "where available". [O HC-rest] CSV health-metric exports are always summarized. [O HC-rest]
- **Time Grouping.** The docs name second, minute, hourly and daily groups. Available choices depend on the date range and destination; there is no exhaustive list. [O\* HC-rest; O HC-manual] Config values seen: `exportAggregation` `"Hours"`, `"Default"`. [S HAE#61, HAE#77]
- **Bucket dates.** A summarized `date` is the bucket start (receiver's inference). Whether summarized points ever carry start/end is unknown. [S circa]
- **Units change with aggregation.** Summarized exports send `active_energy` in kcal and `time_in_daylight` in min; per-sample exports send kJ and s. [S FreeReps units.go] circa saw kJ in all 5052 captured active_energy and basal_energy_burned points. [S circa]
- **Official server recommendation:** Summarize on, interval Days, Batch Requests on, and separate automations for Metrics and Workouts. [O SRV README]

### 4.4 Metric name catalog
**Rule.** Do not hard-code names, and do not trust the official server enum.
- `MetricName.ts` has been unchanged since 2025-02-27 and disagrees with real payloads. PR #7 ("vo2max is incorrect ... vo2_max") was closed unmerged. [O SRV MetricName.ts; S SRV-PR7]
- The MCP/TCP list is a request-filter vocabulary, not export names. [O MCP-tcp]

**Names in documented examples** [O HC-metrics]: `step_count`, `walking_running_distance`, `active_energy`, `heart_rate`, `blood_pressure`, `sleep_analysis`, `blood_glucose`, `dietary_energy`, `carbohydrates` (nutrition example), `sexual_activity`, `handwashing`, `toothbrushing`, `insulin_delivery`.

**Names seen in real payloads** (shape G unless noted) [S HAE#78, substrate, circa, HAE#61, SRV#21]:
- Heart and vitals: `resting_heart_rate`, `heart_rate_variability` (HRV), `respiratory_rate`, `blood_oxygen_saturation`, `vo2_max`, `walking_heart_rate_average`.
- Activity and energy: `physical_effort`, `basal_energy_burned`, `flights_climbed`, `apple_stand_time`, `apple_exercise_time`, `apple_stand_hour`, `time_in_daylight`.
- Gait and mobility: `stair_speed_up`, `stair_speed_down`, `walking_speed`, `walking_step_length`, `walking_asymmetry_percentage`, `walking_double_support_percentage`, `six_minute_walking_test_distance`.
- Audio: `environmental_audio_exposure`, `headphone_audio_exposure`.
- Swimming: `swimming_distance`, `swimming_stroke_count`.
- Body: `weight_body_mass`, `body_fat_percentage`, `lean_body_mass`, `body_mass_index`.
- Others, with conflicts: `cardio_recovery` (one researcher read it in real 2026 payloads; another found no raw payload; the enum agrees) and `apple_sleeping_wrist_temperature` (degC per one researcher). [S circa]

**Enum or MCP list only, not confirmed by any payload** [O SRV MetricName.ts / MCP-tcp; I]:
- `breathing_disturbances`, `apple_move_time`, `atrial_fibrillation_burden`.
- Running: `running_power`, `running_speed`, `running_stride_length`, `running_vertical_oscillation`, `running_ground_contact_time`.
- Cycling: `cycling_cadence`, `cycling_distance`, `cycling_functional_threshold_power`, `cycling_power`, `cycling_speed`.
- Underwater: `under_water_depth` (also accept `underwater_depth`), `under_water_temperature`.

**UNKNOWN:** the Recovery HRV (RMSSD) name. `heart_rate_variability_rmssd` was only proposed in an issue. [S HAE#75]

**Spelling conflicts**

| Real payloads | Official server enum | MCP filter list | Src |
|---|---|---|---|
| `vo2_max` | `vo2max` | `vo2_max` | [S HAE#78, SRV-PR7; O MCP-tcp] |
| `walking_heart_rate_average` | `walking_heart_rate` | – | [S HAE#78] |
| `environmental_audio_exposure` | `environmental_audio` | – | [S HAE#78] |
| `headphone_audio_exposure` | `headphone_audio` | – | [S HAE#78] |
| `swimming_stroke_count` | `swim_stroke_count` | – | [S HAE#78] |
| `walking_running_distance` | – | `walk_run_distance` | [O HC-metrics; O MCP-tcp] |
| `basal_energy_burned` | – | `basal_energy` | [S HAE#78; O MCP-tcp] |
| `weight_body_mass` | – | `body_mass` | [S HAE#78; O MCP-tcp] |
| `apple_stand_time` | – | `apple_standtime` | [S HAE#78; O MCP-tcp] |
| `cardio_recovery` (?) | `cardio_recovery` | `heart_rate_recovery_one_minute` | [S FEEI, nixfred; O MCP-tcp] |

Other receivers also disagree with the enum on `number_of_time_fallen` vs `number_of_times_fallen` and `caffeine` vs `dietary_caffeine` (pairs as reported, enum value first). The MCP list also has `water` and `sugar`. [S SRV-PR7 discussion; O MCP-tcp]

**Units seen**

| Metric or field | Units | Src |
|---|---|---|
| general | `count`, `count/min`, `bpm`, `ms`, `kcal`/`kJ`, `km`/`mi`, `hr`, `mmHg`, `mg/dL`, `IU`, `s`, `%` | [O HC-metrics; S circa, FreeReps] |
| `vo2_max` | `ml/(kg·min)` | [S circa] |
| `physical_effort` | `kcal/hr·kg` | [S circa] |
| audio | `dBASPL` | [S circa] |
| speed | `km/hr` | [S circa] |
| `apple_sleeping_wrist_temperature` | `degC` | [S circa] |
| `time_in_daylight` | `min` / `s` | [S FreeReps] |

Unit strings for vo2_max, respiratory_rate, cardio_recovery, breathing_disturbances, running_*, apple_*_time and apple_stand_hour are otherwise undocumented. Another researcher found no VO2 unit in any payload.

### 4.5 `source` on metric points
- **Type.** A String "when available". [O\* HC-metrics]
- **Forms seen in the wild.** [S HAE#78, irvin, circa, irvin#24]
  - The key is missing.
  - An empty string `""`: every `apple_stand_hour` point; and since 10.0.4 on iOS 27, all merged cumulative metrics (`step_count`, `active_energy`, `basal_energy_burned`, `walking_running_distance`, `flights_climbed`, `apple_stand_time`, `apple_exercise_time`, `time_in_daylight`, `apple_stand_hour`, swimming_*).
  - Pipe-joined in either order (`"<name>'s Apple Watch|iPhone (64)"`).
  - U+2019 curly apostrophes and U+00A0 non-breaking spaces inside names.
- **iOS 27 toggle.** App and device names are exported only when "Enable iOS 27 Sources" is on (Browse → Sources → Source Information). The Help Center advises keeping it off below iOS 27.2 because exports may stall. [O HC-sources] The empty or missing sources are plausibly this toggle. [I]
- **Source is the user's device name** (e.g. `"My Ultra"`), never a model string. [S HAE#60, irvin]
- **Normalize for keys.** Curly vs ASCII apostrophe, NBSP vs space, and pipe order collapsed 10 raw spellings to 9 real sources. Store the raw value as well. [S circa]
- **Per-automation Preferred / Excluded Sources.** Exclusions take precedence. If no selected source has data, the metric returns nothing; there is no fallback. [O HC-rest]
- **Duplicate points** for the same (source, date) happen (e.g. Oura). [S HAE#59]
- **SQLite.** Store `source` as `TEXT NOT NULL DEFAULT ''`. NULLs are distinct in UNIQUE constraints and would create duplicates. [S javaidb, yammer]

### 4.6 Value-scale gotchas
- `blood_oxygen_saturation` and `body_fat_percentage` (units `%`) may be fractions (0–1) or percents (0–100). Receivers disagree. Detect `qty <= 1` → fraction. [S FreeReps migration 000019, FEEI, pocket]
- `apple_sleeping_wrist_temperature` is treated as an absolute temperature (about 35 °C), not the baseline deviation the Health app shows. [I]
- `apple_stand_hour`: consumers count one row per stood hour. What `qty` means is undocumented. [S nixfred]

---

## 5. `data.workouts` (Export Version 2)

### 5.1 Required fields [O HC-workouts]
| Key | Type | Notes |
|---|---|---|
| `id` | String (UUID) | Stable upsert key; the official server upserts on it. [O SRV] |
| `name` | String | Workout type name. **Localized** to the device language on iOS 26+ (e.g. `Outdoor_Ausführen`, `Allenamento di Forza Tradizionale`, `Funktionales Krafttraining`). [S HAE#42, intake, HAE#65] |
| `start`, `end` | Date string | `yyyy-MM-dd HH:mm:ss Z` |
| `duration` | Number (**float**), seconds | Moving time, not end − start; it is shorter when the watch auto-pauses. Use start/end for time windows. [O HAE#11 developer; S MaxAct] |

The same physical effort can arrive twice with different ids (Watch vs iPhone/Hevy). RafalB dedupes at read time on (date, name, start minute), keeping the longest. [S RafalB test_dedup]

### 5.2 Optional fields
"Optional fields depend on available data and your export selections." Fields are absent, not null, when unavailable. [O\* HC-workouts; S MaxAct]

| Key | Shape | Notes | Src |
|---|---|---|---|
| `source` | `{name, identifier}` | Listed under Optional Fields. Individual readings carry separate source *strings*. **Conflict:** one user found it on 0 of 15 REST workouts, the official server schema lacks it, and HAE#65 was closed without comment; real manual exports carry it (e.g. `{"name":"Hevy","identifier":"com.hevyapp.hevy"}`). Accept an object, a string or absence. | [O\* HC-workouts; S HAE#65, bystrek, javaidb] |
| `location` | String: `Indoor`, `Outdoor`, `Pool`, `Open Water` | **Localized** in real exports (`"Interno"`). An Oct 2026 comment mentions a "structured location"; unconfirmed, and an Oct 2026 export still shows a string. | [O\* HC-workouts; S intake, HAE#80] |
| `isIndoor` | Boolean | Prefer it over `location`. | [O\* HC-workouts] |
| `activeEnergyBurned` | `{qty, units}` | Active energy total. | [O HC-workouts] |
| `totalEnergy` | `{qty, units}` | Active + resting. | [O] |
| `intensity` | `{qty, units: "kcal/hr·kg"}` | MET. The old wiki said units `MET`; v1 payloads show `MET`. | [O; S intake, benmurrell] |
| `distance` | `{qty, units}` | Since 10.0.6, GymKit machine distance fills it when HealthKit has none. | [O; S HAE#80] |
| `speed` | `{qty, units}` | "Average speed calculated from distance and duration". | [O] |
| `avgSpeed`, `maxSpeed` | `{qty, units}` | Real captures label them `"km"` while `speed` says `"km/hr"`; values are km/h. avgSpeed reads low because it includes stopped samples. | [O; S MaxAct fixture] |
| `elevationUp`, `elevationDown` | `{qty, units: ft or m}` | v1 used `elevation {ascent, descent, units}`. | [O; O WIKI-old] |
| `temperature` | `{qty, units: degF or degC}` | Ambient, not water. | [O; I] |
| `humidity` | `{qty, units: "%"}` | | [O] |
| `stepCount` | **Array** `[{date, qty, units, source?}]` | Units `count`, or `steps` with Localize Units. Was an object in v1. | [O\* HC-workouts; S MaxAct] |
| `stepCadence` | `{qty, units: "count/min"}` | | [O] |
| `flightsClimbed` | `{qty, units: "count"}` | | [O] |
| `heartRate` | `{min:{qty,units}, avg:{...}, max:{...}}` | **Lowercase** keys. Summary uses recorded workout values when available, otherwise the workout's readings. | [O] |
| `avgHeartRate`, `maxHeartRate` | `{qty, units}` | No `minHeartRate`. | [O] |
| `heartRateData` | Array `[{date, Min, Avg, Max, units, source?}]` | **Capitalized** Min/Avg/Max. Ends at workout end and includes pauses. `source` is often missing in captures; one Ultra 2 automation had `"My Ultra"`. | [O; S bystrek, HAE#60] |
| `heartRateRecovery` | same item shape | The two minutes right after the end. | [O] |
| Series arrays (Include Workout Metrics) | `[{date, qty, units, source?}]` | `activeEnergy`, `basalEnergy`, `cyclingCadence`, `cyclingDistance`, `cyclingPower`, `cyclingSpeed`, `swimDistance`, `swimStroke`, `walkingAndRunningDistance` (+ `stepCount`). The doc says "Many metrics", so the list may be incomplete. HAE#78 also spells `walkingRunningDistance`; accept both. Sample `source` is often `""`. | [O\* HC-workouts; S HAE#78, bystrek] |
| Swimming | various | `lapLength {qty,units}`; `strokeStyle` ∈ Backstroke, Breaststroke, Butterfly, Freestyle, Mixed, Kickboard, Unknown; `swolfScore` Number; `salinity` ∈ "Fresh Water", "Salt Water"; `totalSwimmingStrokeCount {qty, "count"}`; `swimCadence {qty, "count/min"}`. These strings may be localized (unverified). | [O] |
| `effortScore`, `estimatedEffortScore` | `{qty, units: "appleEffortScore"}` | iOS 18+. Independent of Time Grouping and Include Workout Metrics. Chosen via Select Export Fields. Confirmed on 10.0.4, including for historical workouts. | [O; S HAE#76] |
| `route` | Array of points (Include Route Data, GPS workouts) | See 5.3. | [O] |
| `metadata` | Object (arbitrary JSON values) | "populated by any additional data that was not already parsed". `{}` in every real capture; one user saw `[]`, so accept both. | [O HC-workouts, HAE#45; S HAE#58] |
| `events`, `segments`, `laps`, `activities`, `splits` | Arrays | v2 JSON (and Markdown). Present even with Include Workout Metrics off. `splits` appears with distance selected, and the final split is partial. The Help Center gives **no field schema**; see 5.4. | [O\* HC-workouts] |

### 5.3 `route` points
- **Keys** are plain numbers, not `{qty, units}` objects. [O HC-workouts]
  - `latitude`, `longitude`
  - `altitude` (m)
  - `course` (degrees, 0–360), `courseAccuracy` (degrees)
  - `horizontalAccuracy` (m), `verticalAccuracy` (m)
  - `timestamp` (date string)
  - `speed` (m/s), `speedAccuracy` (m/s)
- **Keys can be missing.** For example, a point with no `course` or `courseAccuracy`. Require only `latitude`, `longitude` and `timestamp`, as the official server schema does. [S MaxAct fixture; O SRV Workout.ts]
- **Sampling.** About 1 Hz. Pauses show up as gaps. `route` can be `[]`. Multi-interval Apple Workout sessions may return only one interval's route. [S MaxAct]
- **Old bug.** `route` was sent even with the setting off (closed Dec 2025). Tolerate it regardless. [S HAE#44]
- **v1 keys** were `lat`, `lon`, `altitude`, `timestamp`. Read `latitude` first and fall back to `lat`. [O\* HC-workouts; S HAE#39, irvin#35, philf90]

### 5.4 Interval records (secondary only; the official docs have no schema)
- **`activities[]`** [S intake]
  - Keys: `id`, `index`, `start`, `end`, `duration`, `activeDuration`, `elapsedDuration`.
  - `activityType`: English snake_case, e.g. `cycling`, `walking`, `traditional_strength_training`.
  - `activityTypeCode`: the HKWorkoutActivityType raw value, e.g. 13, 50, 52; sometimes absent.
  - `configuration {locationType: "indoor"|"outdoor" (sometimes absent), swimmingLocationType}`.
  - `boundaryKind: "interval"`, `boundaryOrigin: "recordedActivity"`.
  - `metrics {<name>: {qty, units, origin, sampleCount?, coveredDuration?}}`.
- **Interval metric names.** `heartRateMinimum`, `heartRateAverage`, `heartRateMaximum`, `activeEnergy`, `distance`, `speed`, `paceMile`, `paceKilometre`. [S bystrek]
  - Units: m, m/s, s/km, s/mi, kcal, bpm.
  - `origin` ∈ activityStatistics, sampleSummary, activeTimeCalculation, sampleOverlapEstimate.
  - `boundaryOrigin` ∈ recordedActivity, recordedEvent, distanceInterpolation.
- **`events[]`.** `index`, `type` (`"segment"` seen), `typeCode` (7), `start`, `end`, `boundaryKind`, `boundaryOrigin: "recordedEvent"`. [S bystrek] philf90 reads `type` `pause`/`resume`, but its fixtures are synthetic. [S philf90]
- **`segments[]`.** `index`, `eventIndex`, `start`, `end`, `activeDuration`, `elapsedDuration`, `boundaryKind`, `boundaryOrigin`, `metrics`. [S bystrek]
- **`splits[]`.** Groups of `{boundaryOrigin: "distanceInterpolation", distanceType, targetDistance {qty, units: "km"}, items: [{index, start, end, activeDuration, elapsedDuration, isPartial, boundaryKind, boundaryOrigin, metrics}]}`. [S bystrek]
- **`laps`.** No real sample found.

### 5.5 Include Workout Metrics and workout Time Grouping
- **Toggle.** Version 2 only, "to add readings such as heart rate, active energy, and steps". Version 1 always includes workout metrics. [O\* HC-rest]
- **Grouping.** Minutes or Seconds. [O HC-workouts]
  - Minutes buckets on clock minutes. Seconds buckets on clock seconds, and each timestamp is the start of its second.
  - The first and last bucket may include time just outside the workout.
  - Readings from several devices are combined.
- **Observed granularity.** [S HAE#60, HAE#78]
  - Minutes: Min ≤ Avg ≤ Max.
  - Seconds: about 5 s readings with Min == Avg == Max, and about 2,400 points per series for a 40-minute walk.
  - heartRateRecovery: about 24 instantaneous samples over about 2 min.
- **iOS 27 known issue.** With Include Workout Metrics on, runs can stall with `Swift.CancellationError` and **nothing is POSTed**. Turning the toggle off works around it but drops the series, heartRateRecovery and step count/cadence. [S HAE#78]
- **Toggle off on REST.** Which other fields disappear is unverified. On the MCP path, `includeMetadata:false` also dropped avg/maxHeartRate, isIndoor and location. [S MaxAct; O MCP-src]
- **Naming.** "Include Workout Metadata" historically meant the metric series, not `HKWorkout.metadata`. [O HAE#45]

### 5.6 Workout units
- Localize Units and the energy preference change units together: `count/min` ↔ `bpm`, `count` ↔ `steps`, `kJ` ↔ `kcal`. `stepCadence` stays `count/min`. Spelling is consistent within one payload. [S MaxAct]
- Other unit strings: speed `km/hr`, `kmph`, `mph`, `mi/hr`, `m/s`; swim distance `yd`; temperature `degC`/`degF`; distance `km`/`mi`. [S philf90]
- → Keep a unit synonym table. Treat an unknown distance unit as missing (a bug turned 1640 yd into 1640 km). [S philf90]

### 5.7 Known workout bug (Apple Watch Ultra 2)
- **Bug.** In about 13% of workouts, `heartRateData` held the ~2-minute recovery series and `heartRateRecovery` was missing, so avg/maxHeartRate were wrong too. Seen on Ultra 2, watchOS 26, app 9.0.15, JSON v2, Minutes grouping; the issue is closed. [S HAE#60]
- **Signature.** The first sample equals `end`, the series spans about 2 min, and Min == Avg == Max.
- **Handling.** javaidb detects it (all samples at or after `end` − 1 s) and moves the series to recovery with a flag. [S javaidb] Never let a later, worse re-export overwrite a good record. [S HAE#60]

### 5.8 Version 1 (legacy), for detection only
- **Help Center v1 shape.** [O\* HC-workouts]
  - Keys: `name`, `start`, `end`.
  - Summary objects: `totalEnergy {qty,units}`, `activeEnergy {qty,units}`, `distance {qty,units}`.
  - `heartRateData [{date, qty, units:"bpm"}]` (one `qty`, no Min/Avg/Max).
  - `route [{lat, lon, altitude, timestamp}]`.
  - No `id` and no `duration` shown.
- **Old wiki extras.** [O WIKI-old]
  - `heartRateRecovery [{date, qty, units "count"}]`.
  - `maxHeartRate`, `avgHeartRate {qty, "bpm"}`; `stepCount {qty, "steps"}`; `stepCadence {qty, "spm"}`.
  - `totalSwimmingStrokeCount`, `swimCadence`, `speed`, `flightsClimbed`, `temperature`, `humidity`.
  - `"intesity" {qty, "MET"}` (may be a typo).
  - `elevation {ascent, descent, units}`.
- `duration` was added to automation payloads in 8.0.11. [O HAE#11] A real 2023 v1 export had no `id` and had `isIndoor`. [S benmurrell]
- **v1 → v2 map** [I, from O HC-workouts plus S]:
  - route `lat`/`lon` → `latitude`/`longitude` (+ accuracy, course and speed keys)
  - heartRateData `{qty}` → `{Min, Avg, Max}`
  - `activeEnergy` object → `activeEnergyBurned` (and `activeEnergy` becomes an array)
  - `elevation` → `elevationUp` / `elevationDown`
  - `stepCount` object → array
  - v2 adds `id`, `duration`, `source`, `location`, `heartRate`, the series arrays, `metadata`, the interval records and the effort scores.
- **Branch on JSON type**: `activeEnergy` is a dict in v1 and a list in v2.

---

## 6. `data.stateOfMind`
Requires iOS 18+. [O HC-rest]

| Key | Type | Notes |
|---|---|---|
| `id` | String | Natural key. The official example is a lowercase UUID; real samples were redacted. |
| `start`, `end` | String, **ISO 8601** | e.g. `2024-02-06T22:00:00Z` |
| `kind` | String | `daily_mood` or `momentary_emotion` |
| `labels` | Array of String | lowercase, e.g. calm, anxious, happy, stressed |
| `associations` | Array of String | lowercase or snake_case, e.g. work, fitness, family, current_events, self_care |
| `valence` | Number | −1.0 to 1.0 |
| `valenceClassification` | String | `very_unpleasant`, `unpleasant`, `slightly_unpleasant`, `neutral`, `slightly_pleasant`, `pleasant`, `very_pleasant` |
| `metadata` | Object<String,String>, optional | Omitted when no metadata is available |

[O HC-som]

Real data, 121 records [S HAE#69]:
- `valenceClassification` is English snake_case and **not localized**.
- `metadata` appeared in 0 of 121.
- start == end.
- `labels` and `associations` can be `[]`.
- `valence` can be integer `0`.
- The old wiki typed `valenceClassification` as Number, which is wrong.

---

## 7. `data.medications`
Requires iOS 26+ and per-medication read access. [O HC-rest]

| Key | Type | Notes |
|---|---|---|
| `displayText` | String | User text; may have trailing spaces. [S HAE#70] |
| `nickname` | String, optional | Real data has `""` rather than an omitted key. [S HAE#67] |
| `start` | String | The dose event, not the treatment course. |
| `end` | String, optional | |
| `scheduledDate` | String, optional | Missing means an as-needed dose. [S HAE#70] |
| `status` | String | `Not Interacted`, `Notification Not Sent`, `Snoozed`, `Taken`, `Skipped`, `Not Logged`, `Unspecified`. **Localized** (e.g. Tomado/Omitido). [S HAE#66] |
| `isArchived` | Boolean | |
| `dosage` | Number, optional | Absent on Not Interacted; `1` on both Taken **and Skipped**, so do not sum it. [S HAE#67] |
| `scheduledDosage` | Number, optional | Present in 312 of 315 records. [S HAE#67] |
| `units` | String | `count` in all 315 real records. [S HAE#67] |
| `codings` | Array of `{code, system, version}` | `version` is `""` when unavailable. `[]` in every real record. |

[O HC-meds; dates `yyyy-MM-dd HH:mm:ss Z`; unavailable optional fields are omitted rather than null]

- The old wiki's `form` field was never emitted. [S HAE#67]
- There is no concept identifier. Natural key: (`displayText`, `start`, `scheduledDate`). [S HAE#70; I]

---

## 8. `data.symptoms`
| Key | Type | Notes |
|---|---|---|
| `start`, `end` | String `yyyy-MM-dd HH:mm:ss Z` | Equal values mean a point in time; different values mean a period. |
| `name` | String | Catalog on Supported Data (Headache, Fatigue, Fever, Coughing, Skipped Heartbeat, …). |
| `severity` | String | `Unspecified`, `Not Present`, `Present`, `Mild`, `Moderate`, `Severe`. Flow entries: `No Flow`, `Unspecified Flow`, `Light`, `Medium`, `Heavy`. Change entries: `Increased`, `Decreased`, `No Change`. |
| `cycleStart` | Boolean | Note the spelling, vs `isCycleStart` in cycleTracking. |
| `userEntered` | Boolean | |
| `source` | String | |

[O HC-symptoms, HC-supported]

- `name` and `severity` are **localized** (Fatiga/Presente). [S HAE#66, HAE#73]
- There is no id. Natural key: (`name`, `start`, `end`), with the caveat that a language change splits one history into two. [S HAE#73; I]

---

## 9. `data.cycleTracking`
| Key | Type | Notes |
|---|---|---|
| `start`, `end` | String `yyyy-MM-dd HH:mm:ss Z` | |
| `name` | String | The cycle-tracking type |
| `value` | String | Some types use `""` |
| `isCycleStart` | Boolean, optional | Only on Menstrual Flow entries that mark a cycle start |

[O\* HC-cycle]

**Values by type** [O\* HC-cycle]:
- Menstrual Flow: None, Light, Medium, Heavy, Unspecified.
- Cervical Mucus Quality: Egg White, Watery, Creamy, Sticky, Dry.
- Ovulation Test Result: Positive/Peak, High, Negative/Low, Indeterminate.
- Progesterone Test Result: Positive, Negative, Indeterminate.
- Pregnancy Test Result: Positive, Negative, Inconclusive.
- Sexual Activity: Protected, Unprotected, Unspecified.
- Contraceptive: the recorded type, e.g. Oral, Intrauterine Device.
- `""` for Pregnancy, Lactation and the menstrual-irregularity types.

Notes:
- Basal Body Temperature is exported under `metrics`, not here. [O\* HC-cycle]
- **Conflict.** A real payload has `{"name":"Sexual Activity","value":"Protection Not Used",...}` (with exact times), not the documented `Unprotected`. [S HAE#72] → Store `value` raw.
- **Localized:** `Flujo Menstrual` / `Pesado`, with inconsistent translations. [S HAE#73]
- Natural key: (`name`, `start`, `end`). [I]

---

## 10. `data.ecg`
| Key | Type | Notes |
|---|---|---|
| `start`, `end` | String `yyyy-MM-dd HH:mm:ss Z` | |
| `classification` | String | `Not Set`, `Sinus Rhythm`, `Atrial Fibrillation`, `Inconclusive Low Heart Rate`, `Inconclusive High Heart Rate`, `Inconclusive Poor Recording`, `Inconclusive`, `Unrecognized`. **Localized** (Ritmo Sinusal, Korean). [S HAE#66, healthdb] |
| `averageHeartRate` | Number (bpm) | |
| `numberOfVoltageMeasurements` | Number | Total in the original recording |
| `voltageMeasurements` | Array `[{date: epoch float, voltage: Number (µV), units: "mcV"}]` | About 15,379 per 30 s reading |
| `samplingFrequency` | Number (Hz) | **Float** in real data (`512.6171875`); do not cast to int. [S HAE#69] |
| `source` | String (not an object) | `"ECG"` in real data; localized on a Korean device. [S HAE#69, healthdb] |

[O HC-ecg]

- **No `severity`.** The Supported Data page lists "Severity" but the ECG format page has no such key, and real data never had it (0 of 20). → Follow the format page. [O HC-supported vs O HC-ecg; S HAE#69]
- There is no id. Natural key: (`start`, `source`). [S HAE#70; I] Consider storing the voltage array as one JSON/BLOB column. [I]

---

## 11. `data.heartRateNotifications`
This is **not** a metric; the `heart_rate` metric is the ordinary Min/Avg/Max series. [O HC-hrn]

| Key | Type | Notes |
|---|---|---|
| `heartNotification` | String | Documented identifier: `high_heart_rate_notification`. Seen in real data: `low_heart_rate_notification` (24 of 25), `high_heart_rate_notification`. Reported once in an issue table: `irregular_rhythm_notification`. Not localized. [O\* HC-hrn; S HAE#68, HAE#73, HAE#66] |
| `start`, `end` | String `yyyy-MM-dd HH:mm:ss Z` | About a 10-minute window in real data |
| `source` | **Object** `{name, identifier}` | A plain string in ecg, symptoms and medications. Real identifier: `com.apple.health.<UUID>`. |
| `heartRateData` | Array `[{qty, units ("count/min"), start: epoch, end: epoch}]` | 4 to 8 entries in real data, with start == end as floats |
| `threshold` | Number, optional | Only for high and low notifications |

[O\* HC-hrn; S HAE#68]

**Superseded or alternate shapes.** Parse defensively: `qty` → `heartRate` → `hr`; flat `start` → `timestamp.start`; `hrvData` optional.
- **health-db fixture**, described as a "trimmed real backfill": event start/end as ISO `Z`; `heartRateData` items `{heartRate, hrUnits, timestamp:{start,end,units:"s",measurementDuration}}`; an extra `hrvData [{hrv, units:"ms", timestamp}]`. [S healthdb]
- **Legacy wiki**: `heartRate [{hr, units:"bpm", timestamp:{start,end,interval:{duration,units}}}]` plus `heartRateVariation`. Contradicted by real data: `heartRateVariation` never appears. [O WIKI-old; S HAE#68]

Notes:
- Whether irregular-rhythm records carry `heartRateData`, and with what window, is unknown.
- Natural key: (`heartNotification`, `start`). [I]

---

## 12. Localization matrix
| Field | Localized? | Src |
|---|---|---|
| workouts `name`, `location` | yes (DE, IT seen) | [S HAE#42, intake] |
| medications `status` | yes | [S HAE#66] |
| ecg `classification`, `source` | yes | [S HAE#66, healthdb] |
| symptoms `name`, `severity` | yes | [S HAE#66, HAE#73] |
| cycleTracking `name`, `value` | yes, inconsistently | [S HAE#73] |
| `heartNotification`, `valenceClassification` | no | [S HAE#66, HAE#69] |
| activities `activityType`, `configuration.locationType` | English snake_case | [S intake] |
| metric enums (sleep `value`, `mealTime`, handwashing `value`, insulin `reason`, sexual_activity keys), strokeStyle, salinity | untested | [S HAE#66; I] |

- **Mitigation.** Set the app language to English: Settings → Apps → Auto Export → Language. pt-BR and pt-PT are supported languages. [O HC-lang]
- Store raw strings and map them later; never map them to enums on ingest. [I]
- HealthyApps publishes no translation table, and issues #66 and #73 are open. [S]

---

## 13. Apple Watch Ultra 2 notes
- **Relevant Supported Data display names.** [O HC-supported]
  - Energy and activity: Active Energy, Basal Energy Burned, Apple Exercise/Move/Stand Time, Apple Stand Hour, Step Count, Walking + Running Distance, Flights Climbed, Physical Effort, Time in Daylight.
  - Heart: Heart Rate, Resting HR, HRV (SDNN), Recovery HRV (RMSSD; iOS 27.0.1+), Cardio Recovery, Walking HR Average, VO2 Max, AFib Burden.
  - Running and cycling: Running Power/Speed/Stride/Vertical Oscillation/Ground Contact, Cycling metrics.
  - Swimming: Swimming Distance/Stroke Count.
  - Breathing and sleep: Respiratory Rate, Blood Oxygen, Sleep Analysis, Breathing Disturbances (iOS 18+), Sleeping Wrist Temperature.
  - Environment: Underwater Depth, Underwater Temperature, Environmental/Headphone Audio Exposure.
- **Not on the Supported Data page**, so treat as unsupported: Sleep Apnea events, Sleep Score, standalone heartbeat series, Environmental Sound Reduction, audiograms, per-sample device info (#81 open). [I HC-supported]
- There are no per-workout underwater depth/temperature fields and no per-workout running-dynamics series. Match those metrics to a workout by time window. [I HC-workouts]
- Cycling power and cadence normally need Bluetooth sensors. [I]
- **Recovery HRV.** HAE 10.0.4+, iOS 27.0.1+; export name UNKNOWN. HAE 10.0.5 on iOS 27.0 failed **every** Health Metrics export with "Recovery HRV is not available on this operating system". [O HAE#82; S HAE#75]
- **Ultra 2 quirks seen elsewhere in this spec:**
  - Back-dated resting_heart_rate (1.6).
  - Sleep `inBed` = 0 and `asleep` = 0 (4.2).
  - Segments need a sleep-only automation (4.2).
  - The workout heart-rate bug (5.7).
  - The iOS 27 workout-metrics stall (5.5).
  - `source` is the user's watch name, e.g. "My Ultra" (4.5).

---

## 14. SQLite storage design (derived)
All [I] unless tagged.
- **`raw_requests`**: `received_at_utc`, headers JSON, body BLOB (gzip optional), canonical sorted-key sha256, parse status. Write it first and reply after the commit. [S RafalB, nixfred]
- **`metric_points`**
  - Columns: `name`, `units`, `ts_utc`, `tz_offset_min`, `source TEXT NOT NULL DEFAULT ''`, `qty`, `min`, `avg`, `max`, `systolic`, `diastolic`, `start_utc`, `end_utc`, `value_text` (mealTime/reason/value/foodType), `extra_json`, `request_id`.
  - `UNIQUE(name, ts_utc, source)` with UPSERT. [O SRV {date, source} upsert; S yammer UNIQUE(name,date,source), javaidb]
  - Re-sent buckets: use max for cumulative metrics and last-writer-wins otherwise. [S circa]
  - Do not mix sources when summing cumulative metrics. A real 16,652-step day became 32,361 that way. [S FreeReps DECISIONS]
- **`sleep_nights`**: `UNIQUE(night_local_date, source)`. Never let a smaller or narrower record replace a larger one. [S circa] RafalB keys on (date, source, sleep_start). [S RafalB] Airbloomer replaces only when the new record has at least as many samples. [S Airbloomer]
- **`sleep_segments`**: key (source, start_utc, end_utc, value). [I]
- **`workouts`**: `UNIQUE(id)` plus raw JSON. [O SRV] Series rows are replaced in full per series present. [S javaidb] Routes are deleted and reinserted. [S RafalB] Optionally skip unchanged workouts by canonical hash. [S javaidb]
- **Other sections**:
  - `state_of_mind`: (id)
  - `medications`: (displayText, start, scheduledDate)
  - `symptoms`: (name, start, end)
  - `cycle_tracking`: (name, start, end)
  - `ecg`: (start, source)
  - `hr_notifications`: (heartNotification, start)

  [I, from S HAE#70 and javaidb]
- **Isolation.** Process each record in its own SAVEPOINT so one bad item does not fail the batch. [S javaidb]

## 15. Recommended app configuration (from the evidence)
1. REST API, JSON, Export Version 2. One automation per Data Type; this is mandatory. [O HC-rest]
2. Date Range `Default`, not `Since Last Sync`, plus idempotent upserts. [S HAE#61, HAE#56; O HC-rest]
3. For sleep stages, a dedicated Sleep-Analysis-only automation with Summarize Data off. [S HAE#51]
4. Batch Requests on for large payloads. Generous Request Timeout. [O SRV README; O HC-rest]
5. Localize Units off. [O HC-units] App language English. [O HC-lang] iPhone in 24-hour time. [S irvin#24]
6. On iOS 27 below 27.2, keep "Enable iOS 27 Sources" off and expect empty or missing `source`. [O HC-sources]
7. Workouts on iOS 27: if runs stall, turn off Include Workout Metrics. [S HAE#78]
8. Validate with Manual Upload plus Activity Logs. Capture the first raw POST of each automation before freezing the parser. [O HC-auto; I]

## 16. Conflicts and resolutions
| Topic | Finding A | Finding B | Official | Resolution |
|---|---|---|---|---|
| Workout `source` | Optional `{name, identifier}` (HC; Hevy capture) | Absent in 15 of 15 REST workouts; not in the official server schema (HAE#65) | HC-workouts, re-checked: Optional Fields | Parse an optional object (or string); absence is normal |
| heartRateNotifications samples | `{qty, units, start/end epoch}` (HC; HAE#68) | `{heartRate, hrUnits, timestamp{}}` + `hrvData`, ISO Z (healthdb); legacy `hr` (wiki) | HC-hrn, re-checked | Official shape; tolerate the others |
| Summarized sleep `date` | Midnight with offset (HC; circa) | Non-midnight timestamp (HAE-d#24, irvin); date-only (wiki, FreeReps) | HC example = midnight; meaning undefined (re-checked) | Parse all three; key the night on sleepEnd's local date |
| `session-id` | Request identifier, differs per batch part (HC; HAE#77) | "Groups batches" (FreeReps) | HC-rest | Never group by it |
| cycleTracking Sexual Activity `value` | Protected / Unprotected / Unspecified (HC) | "Protection Not Used" (HAE#72) | HC-cycle, re-checked | Store raw; accept both |
| handwashing/toothbrushing `value` | `Completed` (HC) | `Complete` (legacy wiki) | HC-metrics, re-checked | Accept both |
| Sleep segment keys | date/start/end/startDate/endDate (HC) | `date: null` (irvin); only startDate/endDate (synthetic) | HC-metrics, re-checked | Fallback chain |
| Workout `intensity` units | `kcal/hr·kg` (HC v2; real) | `MET` (wiki; v1 real) | HC-workouts | v2 kcal/hr·kg, v1 MET |
| ECG `severity` | Listed on Supported Data | Not on the ECG page; 0 of 20 real | HC-ecg | Not expected |
| Route keys | latitude/longitude (HC v2; real) | lat/lon (RafalB; v1) | HC-workouts, re-checked | latitude, falling back to lat |
| Units of heart rate / energy | count/min, kcal (HC examples) | bpm (Localize Units); kJ (circa, FreeReps per-sample) | HC-units: units follow preferences | Read per-metric `units`; keep a synonym table |
| Metric names | Official server enum (vo2max, …) | Real payloads (vo2_max, …) | Enum is official but stale (PR #7) | Store names as received |
| `cardio_recovery` | Seen in real 2026 payloads (per researcher 1) | No raw payload seen (researcher 6) | Enum: cardio_recovery | Accept, but unconfirmed |
| Timeout | 60 s observed (HAE#77) | requestTimeout 43200 in a config (HAE#61) | HC: configurable, no default | Reply in seconds |
| medications `nickname` | Optional, omitted (HC) | `""` (HAE#67) | HC-meds | Accept both |
| Workout `metadata` | `{}` (HC; real) | `[]` (HAE#58) | HC-workouts | Accept both |

## 17. Open questions
See the `open_questions` field. The ones that block the parser: Recovery HRV name, beat-to-beat HRV keys, Portuguese enum strings, the heartRateNotifications shape on the user's build, and whether plain http to a LAN IP works on iOS 17+.
