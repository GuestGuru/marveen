# Ami az upstream-atvetelbol KIMARADT, es miert

## v1.56.0 átvétel (2026-12-20): ami a fork-oldalon eltér, és miért

Kimaradt upstream hunk nincs. 39 ütköző fájl, mind összefésülve; ahol az upstream egy
GG-módosítású kódrészt ÁTKÖLTÖZTETETT, a GG-változás az új helyre került:

- `src/web/agent-create.ts` (`createAgentFromSpec`): az upstream ide vitte az ügynök-létrehozást a
  `routes/agents.ts`-ből. A GG `resolveSelectedModelId` (IT-1569) és a `writeAgentOwner` a persona
  generálása ELŐTT ide költözött.
- `src/web/routes/agents.ts`, `setupAgentChannel`: a két `access.json`-írás (DM-párosítás és Google
  Chat) továbbra is a GG `mergeAccessFile`-on megy, nem írja felül a korábbi jóváhagyásokat.
- `src/web/agent-scaffold.ts`, `inheritedMcpConfigForNewAgent`: a GG `withOwnGgIdentity` most a
  közös öröklő függvényben fut, tehát a codex-preflight és a csatorna-telepítés útja is a saját
  gg-mcp identitást kapja, nem a fő ágensét.
- `src/web/agent-scaffold.ts`, `fleetBaseRulesTemplate`: a flotta-szabályok upstream szerint egy
  közös sablonba kerültek (a csomag-ügynök is ezt kapja). Benne maradt a GG 3. szabály
  (`ggFleetRule7`), a 9. szabály (`ggFleetRule8`), az `agent-msg.sh`-s ping-recept a nem-helperes
  ágon, és a Drive-kérdés az ügynök saját gazdájához megy (`resolveAgentOwner`).
  **Eltérés:** az upstream angol ügynök-szöveg ága (`agentTextLang() === 'en'`) a GG 3. és 9.
  szabályt NEM tartalmazza; nálunk a magyar ág fut. A gazda neve az angol ágban is a
  `resolveAgentOwner`-ből jön.
- `src/web/agent-process.ts`, `rewriteAgentClaudeMdOnStart`: a GG `ensure*Section` hívások
  (memória-szabályok, flotta-szabályok, küldés-megbízhatóság, céges agy) az upstream új
  start-függvényébe kerültek, az eddigi sorrendben.
- `scripts/hooks/outgoing-copy-gate.py`: az upstream a JS-futtató ágat `_runtime_run_sends`-be
  vitte; a GG proxy-bundle ág (`_gg_is_mcp_proxy_bundle`) oda került, az összes upstream
  ellenőrzés (runtime-opció, preload, címzett-flag) UTÁN.
- `src/gg/stuck-input-queue-reinject.ts`: az upstream `classifyAgentMessage` a SOR-t kéri
  (HMACINBOUND1125, aláírt tulaj-hang). A GG újra-beíró ugyanezen az osztályozón rakja össze a
  keretet, ezért a keret soha nem lehet bizalmasabb, mint a routeré.

A merge közben javított, GG-oldali hibák és igazítások (a tesztek mérték ki):

- `src/gg/fleet-channel-hooks.ts`: **élesben is meglévő hiba**. A sub-ágensek három, azonos parancsú
  copy-gate bejegyzését az upstream hook-frissítő (`upgradeLegacyHookCommands` / `syncHookMatchers`)
  minden induláskor az UTOLSÓ matcherre hajtotta össze, és a másik kettőt újra hozzáadta. Mérve
  2026-12-20-án, csak olvasva, mind a hat élő sub-ágensen: 23 copy-gate bejegyzés, mind a telegram reply
  matcheren, egy sem a Bash és a send_email úton. Javítás: EGY bejegyzés horgonyzott alternációval
  (`^(?:Bash|.*send_email.*|mcp__plugin_telegram_telegram__reply)$`); a hookok `python3 -I -S`-sel
  futnak, a brain-promotion kapu az upstream fail-closed formában (`pythonHookCommand`, `onFailure: block`).
  A meglévő ügynök-fájlokban a régi, duplikált bejegyzések megmaradnak (a frissítő a matcherüket
  átállítja, de nem törli őket): ez külön takarítás, gazda-döntés.
- `.claude/settings.json` és `scripts/hooks/brain-promotion-save-gate.py`: a fő ágens brain_save kapuja
  is az upstream fail-closed formát kapta (`gate-run.sh`, `python3 -I -S`, `onFailure: block`); a szkript
  a `-I` miatt maga teszi vissza a saját mappáját a `sys.path`-ra.
- `scripts/hooks/outgoing-copy-gate.py`, `_TECH_GLUED` (GATEPCT930): a toldalék-maszk csak latin/magyar
  betűt nyel, és a vége rögzített. Előtte `[^\W\d_]` (bármely írásrendszer) volt, ami egy cirill
  homoglifát a toldalékban elrejtett a homoglifa-szabály elől. Szűkebb maszk, szigorúbb kapu.
- `scripts/hooks/ledger_lib.py`, `REPLY_TOOLS`: felvéve a `gromzo-channel`, különben a GG provider-szűrő
  minden gromzo-sort eldobott, amit az upstream sender-kapu már átengedett.
- `src/web/agent-put-fields.ts`: a GG `owner` mező tulaj-munkamenethez kötött (OWNERGATE), mint a persona-fájlok.
- `src/web/agent-scaffold.ts`, `fleetBaseRulesTemplate`: a GG `agent-msg.sh` ping-recept
  `MARVEEN_TOKEN_FILE=<az ügynök token-fájlja>`-val fut, így a saját tokenes ügynök nem a közös tokennel küld.
- `src/config-registry.ts`: a `DEFAULT_AGENT_MODEL` és a `MARVEEN_WORKER_MODEL_FAST` ugyanazt a GG listát
  kínálja (`GG_AGENT_MODEL_CHOICES`), az upstream WORKERMODELFAST1109 szándéka szerint.
- `web/app.js`: a GG `deepseek-flash` azonosító saját fordítási kulcsot kapott (HOSTINGERI18NFU2).
- Upstream tesztek GG-hez igazítva (GG-kommenttel): conversation-ledger (provider-névtér, `provider=` mező,
  provideren belüli chat_id nélküli tartalék), install-drift-repair (a GG saját két enabledPlugins kulcsa
  nélküli „shipped" fájl), outgoing-copy-gate-hyphsuffix1119 (a kontroll a GG maszkot is kikapcsolja),
  hook-onfailure-block és gate-run (+1 kapu), agent-start-claudemd-* (a négy GG blokk), fleet-base-rules-*
  (a magyar hash-ek újrarögzítve), schedule-unauth-run, docker-hostinger-compose (`-gg.N` levágva),
  worker-model-fast, agent-form-i18n, agent-write-owner-gated, seed-i18n-parity (két GG-only seed).

**Ismert, NEM javított eltérés (piros teszt marad):** az upstream angol ügynök-szövegek (`agent-scaffold-en.ts`,
`i18n/en/scheduled-tasks/{dream-engine,memoria-heartbeat,reggeli-napindito}`, `templates/en/CLAUDE.md.template`)
nem tartalmazzák a GG magyar változtatásait. A `generated-sections-en` (16), `seed-lang-en` (3) és
`persona-template-en` (1) teszt ezt méri. Ezen a telepítésen a magyar szöveg fut; a javítás az angol ikrek
GG-tartalommal való frissítése, külön munka.

Szándékos fork-eltérések, amiket a merge megtartott:

- `src/config-registry.ts`: a `DEFAULT_AGENT_MODEL` választólistája az upstream
  `AGENT_MODEL_CHOICES` mínusz a GG régi azonosítói (`claude-opus-5`, `claude-opus-5[1m]`,
  `claude-sonnet-5`, `claude-haiku-4-5-20251001`), ezek `legacyValueSet`-ként elfogadottak
  (IT-1569); plusz a csupasz `claude-opus-5-5` (a GG `.env` ezt futtatja). Az új upstream
  `claude-haiku-4-5` alias választható maradt. A `MARVEEN_WORKER_MODEL_FAST` az upstream listát kapja.
- `src/web/model-suggest.ts`, a `/api/models/available` Claude-listája és a `web/index.html`: a GG
  IT-1569 marad (Haiku 5.5 / Sonnet 5.6 / Opus 5.6 ajánlás 2026-12-21 óta, a Haiku 4.5 nem kínált opció).
- `src/memory.ts`: a napi napló bemenete a GG `getDigestInputMemories` (chat_id ÉS agent_id, #1225),
  nem az upstream MEMCHATID1123 teljes-tár olvasása. **Nyitott kérdés:** az upstream indoklása
  szerint a chat_id-szűrő elrejtheti az eltérő chat id-vel írt sorokat (az API és a napló az
  ALLOWED_CHAT_ID-t írja, a napi összefoglaló a feloldott tulaj-chatet). Ez a GG-szelektorra is
  igaz lehet; mérni kell, mielőtt bárki a chat_id-szűrőt kiveszi.
- `scripts/hooks/ledger-capture.py`: a GG ismert-provider szűrő megmaradt (`REPLY_TOOLS`), az upstream
  sender-kapu (WRAPPEDCHANNEL1207) és szerep-címke mellett. **Mellékhatás:** a `gromzo` csatorna
  nincs a `REPLY_TOOLS`-ban, így a gromzo-sorok nem kerülnek a ledgerbe. Ezen a telepítésen gromzo
  nincs bekötve; ha lesz, a `REPLY_TOOLS`-t kell bővíteni.
- `scripts/hooks/ledger-live-drain.py` és `ledger-replay.py`: a GG provider-névtér (csupasz chat_id,
  `provider=` mező, csatorna-címke a fordulókon) az upstream szerep-címkézés (LEDGERROLELABEL1104)
  mellett él.
- `scripts/skill-index.sh`: az upstream `skill-desc.py` váltotta a GG `extract_desc`-et (ugyanazt
  javították); a GG markdown-pipe escape (`|` -> `\|`) megmaradt.
- `update.sh`: a GG CHAT_ID -> ALLOWED_CHAT_ID tartalék és figyelmeztetés az upstream új
  `render_persona_file` előtt.
- `seed-skills/fleet-helper/scripts/README.md`, `skills/skill-factory/SKILL.md`: az upstream magyarra
  fordította őket; a GG bekezdések (ékezet-kapu, napló-fejléc, a globális skill indexe) magyarul
  kerültek be.

## v1.46.1 átvétel (2026-11-05): ami a fork-oldalon eltér, és miért

Kimaradt hunk nincs: a `.github/workflows/test.yml` és a `morning-stamp-gate.test.sh` is
átjött. A `morning-briefing.sh` most az upstream sentinel- és kézbesítési útját futtatja, a
promptban egy GG-eltéréssel (e-mail és naptár a `gg-napi-forras.sh`-ból). A v1.40-es
szekció két tétele ezzel lezárult.

Szándékos fork-eltérések, amiket a merge MEGTARTOTT vagy ÚJONNAN vett fel:

- `scripts/hooks/bash-egress-parser.mjs`, `ggProxyExec`: a gg-mcp proxy `exec` szegmense
  nem kerül megítélésre, mint a merge előtt. Az upstream launched-fetch olvasata 1824 valós
  flotta-parancsból 15-öt tiltott volna (Linear, Slack, Google Drive a proxyn át).
- `scripts/hooks/outgoing-copy-gate.py`, `_gg_is_mcp_proxy_bundle`: a proxy bundle nem
  levelező szkript, a `--` utáni argv-t ítéli meg a kapu (a bundle levélküldő kódja miatt
  a fő ágens minden proxy-hívása tiltva lett volna).
- `scripts/self-pace-gate.mjs`, `isScheduleDeleteCurl`: a sub-ágens ütemezés-törlési sávja
  (gazda-döntés, 2026-09-17) az upstream új `scheduleSurfaceDeny`-jában is nyitva marad.
- `src/gg/brain-promotion-fleet.ts`: az átemelő feladatok írás után regisztrálódnak a
  hash-registryben (#2003), különben a runner nem indítaná őket.
- `src/web/routes/memories.ts` és `src/db.ts`: a GG owner-guard (PUT `owner`, DELETE
  `?owner=`) az upstream verziózás, dedup és törlés-jóváhagyás MELLETT él tovább.
- `src/config-registry.ts`: a `DISTRIBUTION_DEFAULT_AGENT_MODEL` a GG IT-1569 döntése
  szerint `claude-opus-5[1m]` marad (az upstream `claude-opus-5-5[1m]`-re emelte).

## v1.40.0 átvétel (2026-10-03): a `.github/workflows/test.yml` bővítése

Az upstream kilenc új CI-lépést tett a `test.yml`-be (egress-drift-scan, dash-audit-scan,
mio-orszem-precheck, memory-link-audit, keepalive-probe-install, morning-stamp-gate,
morning-timer-park, userbot-arming-gate, supabase-q-token-hiding). A fájl a mi
változatunkon maradt, mert a push-token `workflow` scope nélkül nem írhat
`.github/workflows/` alá (lásd `gg-fork-push-lanc`, MEGHALADOTT A FAL). A tesztek
maguk bent vannak, csak a CI nem futtatja őket. Pótlás: a gazda commitolja a
`git show v1.40.0:.github/workflows/test.yml` tartalmát.

A `scripts/__tests__/morning-stamp-gate.test.sh` sem jött át: az upstream napindító
sentinel-sort vár a `-p` futástól (MORNING_SENT_OK), a mi `morning-briefing.sh`-nk viszont
a szöveget kéri el, és maga küldi Bot API-val. Nálunk a napi pecsét csak a Bot API
`"ok":true` válasza után íródik, ami közvetlen kézbesítési bizonyíték, tehát a teszt
egy olyan kódutat mérne, ami ebben a forkban nincs.

Ugyanebben az átvételben az upstream történet újraíródott: a `v1.38.0` új gyökér-commit,
a v1.37.0-val nincs közös őse. A merge explicit háromutas volt, a `v1.37.0` bázissal
(`git read-tree -m -u v1.37.0 HEAD v1.40.0`). Innentől a közös ős a `v1.40.0`.

## Piros baseline: két bukó teszt a HEAD-en (mérve 2026-09-10)

A teljes suite ezen a napon **2 failed / 393 passed** (5046 teszt zöld, 1 skipped).
Mindkettő a HEAD-en is bukik, egy érintetlen worktree-n megismételve, tehát nem az aznapi
változások okozták. Azért áll itt, mert **egy piros baseline elrejti az új törést**: aki
ezután futtatja a suite-ot, nem tudja megkülönböztetni a sajátját a régitől, és a doksi
egy szekcióval lejjebb pont azt mondja ki, hogy CI híján minden „zöld" állítás lokális
mérés marad.

1. **`template-identity-hygiene`** -- ez a MIÉNK volt, és **javítva** (1b94c54):
   a `seed-skills/fleet-helper` két fájljában élő abszolút útvonal (`/home/gg/marveen`)
   állt egy kommentben, amit a teszt tilt, mert a seed-skillek más telepítésekre mennek.
   A magyarázó példa `<install-dir>`-re cserélve, mind a négy példányban (seed és élő).

2. **`scripts/__tests__/conversation-ledger.test.sh`** -- 48/50, **NEM javítva**, mert
   upstream kód és upstream teszt (LEDGERPROV826 / #1079, illetve a provider-tudatos
   kézbesítés #1074). A két bukás:
   - `discord inbound keeps its chat_id`: a teszt `20000000002`-t vár, a kód
     `discord:20000000002`-t ad. A provider-prefix a több-provideres átállás része,
     tehát valószínűleg a TESZT az elavult, de ezt nem találgatjuk.
   - `live drain: did not surface the open question`: a formátum-illesztés bukik,
     a kérdés szövege egyébként ott van a kimenetben.

   **Miért nem javítottuk (2026-09-10-i indoklás):** ha a teszt állítását igazítjuk a
   kódhoz, azzal elfedhetünk egy valódi upstream regressziót. Ez upstream döntés, nem
   fork-döntés. A fork-oldali teendő annyi, hogy a baseline ismert legyen.

   🟢 **MÉRVE 2026-09-19, ÉS A FENTI FELTEVÉS MEGDŐLT: nem regresszió, hanem
   FORK-LEMARADÁS.** Egy eldobható worktree-ben az `upstream/main`-en (v1.38.0)
   futtatva ugyanez a teszt **52/52 zöld**. Vagyis az upstream mindkét bukást javította
   azóta, és nálunk azért piros, mert a `ledger-capture.py` és maga a teszt is RÉGEBBI
   nálunk (a blob-hash mindkettőn eltér).
   **A teendő tehát nem fork-döntés és nem folt, hanem az UPSTREAM-ÁTVÉTEL.** Van egy
   félbehagyott `chore/upstream-1.37.0` ág, az upstream pedig már v1.38.0-n áll.
   **Amit ebből meg kell jegyezni:** a „valószínűleg a teszt az elavult, de nem
   találgatunk" helyes óvatosság volt, csak elmaradt a hozzá tartozó MÉRÉS. Az egy
   worktree és egy parancs volt, és kilenc napig senki nem futtatta le. Ugyanaz a
   forma, mint a workflow-scope falnál: a blokkoló ok elavult, és nem szólt róla senki.

## v1.36.0 (merge 2026-09-01)

**`.github/workflows/test.yml`** -- az upstream uj CI-munkafolyamata, ami PR-eken
lefuttatja a `vitest`-et es a `tsc`-t. ~~**NEM sikerult felvinni.**~~

🟢 **MEGOLDVA 2026-09-19, es a megoldas nem emberi lepes volt: a fal maga szunt meg.**
A fajl a sajat tokenunkkel, a szokasos proxy-push uton felment (PR 592/593), es
mind a ket belso PR elsore mergelodott. Vagyis a lenti ket "emberi lepes" kozul
EGYIKRE SEM volt szukseg. **A blokkolo ok elavult, es errol semmi nem szolt** --
18 napig allt a fajl verziozatlanul a munkafaban, mert 2026-09-01 ota senki nem
probalta ujra.

**Amit NEM mertunk, es ezert nem allitjuk:** hogy MIERT szunt meg. A token
scope-jait innen nem olvassuk ki, tehat a legkezenfekvobb magyarazat (a token
azota kapott `workflow` scope-ot) megmeretlen. A mert teny a kimenetel.

**A tanulsag, ami fontosabb ennel az egy fajlnal:** ebben a doksiban minden tetel
egy BLOKKOLO OKRA hivatkozik, es egy blokkolo ok ugyanugy elavul, mint egy
merooszam -- csak nem szol rola senki. **Egy kimaradt hunk ujraprobalasa olcsobb,
mint a felirasa.** Aki ezt a fajlt olvassa, eloszor probalja meg ujra a muveletet,
es csak utana keressen emberi lepest.

**Es amit a bekapcsolas azonnal megmutatott:** a suite PIROS volt, es ELOZETESEN az
(a bekapcsolas elotti commiten, a42d6a4, ugyanaz a ket teszt bukik). Negy sertes,
mind a mienk: ket sablonban beegetett abszolut utvonal es ketszer egy `{{CHAT_ID}}`
helyorzo, amit a seed nem helyettesit. Javitva a PR 594/595-ben. Ez pontosan az,
amiert a CI kell: a piros alapvonal addig lathatatlan volt.

A push elszallt:

```
! [remote rejected] refusing to allow a Personal Access Token to create or
  update workflow `.github/workflows/test.yml` without `workflow` scope
```

A gg-mcp GitHub-tokenje finomhangolt, es nincs benne `workflow` scope. Ez NEM
megkerulheto a Git Data API-val sem: a korlat a tokenre vonatkozik, nem az utra.

**Amit ez jelent:** a forkban tovabbra sincs CI, ami PR-en futtatna a teszteket --
minden "N/N zold" allitas lokalis meres marad, amit a PR feje nem tud bizonyitani.
Pontosan az a hianyossag, amit az upstream ezzel a fajllal javitott.

**A javitas ket lehetseges utja, mindketto emberi lepes** (tortenetileg, 2026-09-01-en
-- egyikre sem volt szukseg, lasd a fenti zold bekezdest)**:**
1. a gazda hozza letre a fajlt egy commitban (a tartalma az upstream
   `Szotasz/marveen` `main` againak `.github/workflows/test.yml`-je), VAGY
2. a gg-mcp GitHub-tokenje kapjon `workflow` scope-ot, es akkor a kovetkezo
   atvetel maga viszi.

**A fajl tartalma nem veszett el:** `git show upstream/main:.github/workflows/test.yml`.

⚠️ Ez a doksi azert letezik, mert egy kimaradt hunk csendben nem letezove valik.
A 2026-08-09-i atvetelnel ket hunk maradt ki (install-linux.sh, package-lock.json)
es csak azert derult ki, mert bekerult a PR leirasaba.
