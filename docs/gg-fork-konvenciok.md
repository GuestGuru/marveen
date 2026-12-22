# GG fork — kódmódosítási és kiadási konvenciók

Ez a checkout a `Szotasz/marveen` **forkja**: `GuestGuru/marveen`. Az upstream aktívan
fejlődik (naponta több release), és mi rendszeresen átvesszük a változásait. Minden
szabály alább ebből az egy célból következik: **az upstream átvétele maradjon olcsó.**

Ha te (az itt futó ágens) a saját kódodba nyúlsz egy javítás miatt, ezeket kövesd.

---

## 1. Saját kiegészítés → saját fájlba, ne meglévő upstream fájlba

Ez a legfontosabb szabály. Minden upstream fájl, amit módosítunk, egy jövőbeli
merge-konfliktus — az általunk **létrehozott** fájlok viszont soha nem ütköznek.

**Így csináld:**

- Új logika → új modul a **`src/gg/`** alatt. Ez a könyvtár az upstreamben nem létezik,
  tehát teljes egészében a miénk (első lakója: `src/gg/access-merge.ts`).
- Új teszt → **saját tesztfájl**, ne bővítsd az upstream tesztfájlját.
- Új dokumentáció → saját fájl a `docs/` alatt (mint ez itt).

**Ha mégis elkerülhetetlen upstream fájlt módosítani** (mert egy hívási pontot be kell
kötni), akkor:

1. a lehető **legkisebb felület** — ideálisan egyetlen sor, ami egy `src/gg/` modult hív,
   miközben az érdemi logika a mi fájlunkban van;
2. **jelöld meg kommenttel**, hogy ez fork-változtatás és miért, hogy egy konfliktusnál
   három hónap múlva is eldönthető legyen, melyik oldal kell:

   ```ts
   // GG fork: az access.json-t MERGE-eljük, nem írjuk felül (lásd src/gg/access-merge.ts)
   ```
3. a commit üzenete mondja ki, hogy fork-specifikus.

Jelenleg módosított upstream fájljaink (ezekre számíts konfliktusra): `install-linux.sh`,
`src/web/routes/agents.ts`, `src/web/update-checker.ts`, `scripts/hooks/ledger*.py`,
`src/web.ts` és `src/web/agent-process.ts` (az `ensure*Section` bekötések) (kiegészítve
2026-09-30, IT-1178); a `src/web.ts` hook-ágában az `ensureBrainPromotionForFleet` hívás is (2026-10-03, IT-1289,
lásd `docs/gg-brain-promotion.md`). A `src/web/channel-intake-monitor.ts` `parseIntakeProbe`-ja is (2026-10-11): egy sor, ami a Telegram 5xx/429-et nem tokenhibának veszi, lásd `src/gg/intake-probe-status.ts`. A `src/web/agent-scaffold.ts` `ensureAgentHooks`-a is (2026-12-20, HOOKDEDUPE1220): egy hívás, ami a lemezen álló, teljesen azonos hook-csoportokat összevonja, lásd `src/gg/hook-dedupe.ts`. Az Opus 5.6 modell-felvétel (2026-12-21, OPUS56DEFAULT1221) egy-egy sort tesz a `src/claude-cli-support.ts` táblájába, a `src/web/routes/agents.ts` és a `web/index.html` modellválasztójába, a `web/lang/hu.js`/`en.js`-be, és két elvárt listát bővít a `src/__tests__/picker-cli-gate.test.ts`-ben: ha az upstream felveszi a modellt, a mi soraink törlendők. A Sonnet 5.6 és az új kiválasztás (2026-12-21, CLAUDE56SELECTION1221) ugyanezeket a fájlokat érinti, továbbá a `src/web/agent-config.ts` választási aliasait, a `src/web/model-suggest.ts` ajánlását és a `web/app.js` ártábláját; a két aktuális modell egy helyen áll: `src/gg/claude-model-line.ts`.

---

## 2. Ágstruktúra: `develop`-ra dolgozunk, `main`-ről frissül a szerver

Ez a fork két különböző konvenció metszéspontjában él:

- az **upstream default ága a `develop`** — ott folyik a fejlesztés, a `chore(release)`
  commit is oda megy, a `main` azt fast-forwardolja, a tag a `main`-en ül;
- a **futó telepítés viszont a `main` ágon áll**. Az `update.sh` nem hardcode-ol ágat:
  a checkout **aktuális** ágát húzza (`git pull --ff-only origin/$CURRENT_BRANCH`),
  és a `/home/gg/marveen` checkout `main`-en van.

**Következmény, amin könnyű elcsúszni:** a `develop`-ra mergelt munka **önmagában nem jut
ki élesbe**. Aki csak a `develop`-ot mergeli, majd frissít, azt látja, hogy „nem történt
semmi" — mert a szerver a `main`-t húzza, ami közben nem mozdult.

A kiadás sorrendje: feature branch → PR → develop → PR → main → frissítés a GG-hoszton.

**Modellválasztó frissítése a GG-hoszton (ellenőrizve 2026-12-21).** A
`gg-mcp-deploy/deploy/update-marveen.sh` jelenlegi overlaye a régi `claude-opus-5`
értéket írná a `.claude/settings.json` fájlba. A futó telepítésben ez a kulcs hiányzik,
a főágens modelljét a `.env`, a háttérfolyamatokét a `store/config-overrides.json`
adja. Ezt az overlayt ne alkalmazd erre a kiadásra. Tiszta checkoutban ellenőrizd a
jóváhagyott main commitot, majd `git pull --ff-only origin main` és változatlan
függőségeknél `npm run build` következik. Ellenőrizd a `dist/.built-commit` értékét,
a beállítások változatlanságát és az érintett szolgáltatás újraindítása után az
új modellválasztást. A dashboard választójához a dashboard újraindítása elég.
Az upstream `update.sh` nem állítja helyre a GG egyedi beállításait.

## 3. Upstream átvétele

A teljes munka WORKTREE-ben megy: v1.46 óta a `db-write-gate.mjs` az éles checkoutban
tiltja a `git fetch upstream`-et, a merge-et, a commitot és az ágváltást (csak a
`git fetch origin` és a záró `git pull --ff-only origin <ág>` marad nyitva).

```bash
git worktree add -b chore/upstream-<verzio> /home/gg/wt-up<verzio> origin/develop
cd /home/gg/wt-up<verzio>
git fetch upstream --tags
git rev-list --left-right --count HEAD...upstream/main   # ahead / behind
git merge --no-commit --no-ff upstream/main
git diff --name-only --diff-filter=U                     # a valódi konfliktusok
npm ci                                                    # saját node_modules, nem symlink
```

A konfliktusok jellemzően a fork által is módosított upstream fájlokban jönnek: a
`package.json` / `package-lock.json` verziósora (mechanikus), és ahol MI vagyunk a
bővebbek (`agent-scaffold.ts`, `routes/memories.ts`, `db.ts`, a kapuk a
`scripts/hooks/` alatt): ott nem választani kell, hanem összefésülni. Merge után
`npx tsc --noEmit`, `npm run build`, `npx vitest run`, és a `docs/UPSTREAM-KIMARADT.md`
frissítése a szándékos eltérésekkel. Mérés nélkül ne állítsd, hogy kész.

---

## 4. Verziószám: `-gg.N` az upstream verzió tetején

A fork verziója mindig az átvett upstream verzió + `-gg.N` semver prerelease suffix:
`1.25.1-gg.1`, `1.28.0-gg.1`. Ugyanaz az upstream verzió több GG-kiadást is kaphat
(`-gg.2`, `-gg.3`).

Ez nem kozmetika: a dashboard release-parsere (`src/web/update-checker.ts`) **kifejezetten
erre az alakra van felkészítve** — nélküle a verzió a csupasz upstream számnak látszott,
a `-gg.1` pedig beszivárgott a release összefoglalójába.

---

## 4b. Skillek és ütemezett feladatok: hova kerül a repóban

Ez 2026-08-13-ig kimondatlan volt, és emiatt két skill meg egy feladat **sehol nem
létezett a lemezen kívül**. A szétválasztás elve: *kimehet-e egy idegen
telepítésre anélkül, hogy hazudna?*

| könyvtár | kinek | mód |
|---|---|---|
| `seed-skills/` | minden telepítésnek | **verbatim** (nincs placeholder!) |
| `seed-scheduled-tasks/` | minden telepítésnek | template (`{{INSTALL_DIR}}`, `{{MAIN_AGENT_ID}}`, …) |
| `templates/scheduled-tasks/` | telepítéskori scaffold, csak ha a cél még nem létezik | template |
| `scheduled-tasks/` | **ennek** a telepítésnek a saját feladatai | template, de nem seedeli semmi |
| `gg-skills/` | ~~ennek a telepítésnek a GG-specifikus skilljei~~ **ÜRES 2026-09-01 óta** | csak mutató README |

🔴 **2026-09-01: a GG-specifikus skillek ÁTKÖLTÖZTEK a privát
`GuestGuru/gg-agent-skills` repo `skills/` mappájába.** Lokális checkout:
`~/gg-agent-skills`, felülírja a `GG_PRIVATE_SKILLS` környezeti változó.

Az ok nem a mappa neve volt, hanem hogy **ez a fork PUBLIKUS, és a tükrözés
AUTOMATIKUS**: a dream-engine éjszakánként futtatja a szinkront `--fix`-szel, a
`scripts/hooks/skill-mirror-guard.py` pedig szól, ha lemarad. Vagyis minden
GG-skill MINDEN jövőbeli szerkesztése magától publikálódott -- és az aznapi
majdnem-baleset épp egy MEGLÉVŐ skill szerkesztése volt, nem új skill.
Átállítva: `gg-skill-tukor-sync.sh`, `onellenorzes.sh`, a dream-engine leírása.

⚠️ **A másolás és a felküldés két külön lépés:** a `--fix` csak lemezre másol, a
privát repót KÜLÖN kell pusholni -- az nem a marveen push-láncon megy.

⚠️ **És a hatókör-szűkítés NEM visszamenőleges.** Ami korábban ide került, az a
git-történetben publikus maradt. A titok-audit a KIKÜLDÉS ELŐTT ér valamit;
utána már nem audit, hanem leltár. (marlenka pontja, 2026-09-01.)

Két buktató, mindkettő mérve:

1. **A `seed-skills/` verbatim másol**, tehát oda `{{...}}` placeholdert TENNI
   ÉRTELMETLEN — literálisan menne ki. Ezért oda csak olyan skill kerülhet,
   amiben nincs gép-specifikus útvonal. 2026-08-13-i mérés: egyetlen ottani
   SKILL.md sem említi a `gg-mcp`-t vagy a `guest.guru`-t, és ez szándékos
   (IT-451: a GG-tudás a `gg_knowledge_*` toolokba került, nem skillbe).
   A `gg-mcp-iras-proxy` tizenegy helyen hivatkozik a `/home/gg/gg-mcp`-re,
   amire nincs is placeholder — ezért a privát `gg-agent-skills/skills/`, nem `seed-skills/`.
2. **A helyben patchelt seed nem vész el, de elszakad.** Az `update.sh`
   `seed_copy_is_untouched()`-e megnézi, hogy a telepített fájl egyezik-e a repo
   utolsó 25 revíziójának valamelyikével; ha nem, MEGTARTJA a helyi változatot.
   Vagyis a kézi javítás túléli a frissítést, de **csak azon az egy gépen
   létezik**, amíg valaki át nem vezeti ide. Skill-patch után ezért ellenőrizd:

   ```bash
   diff seed-skills/<nev>/SKILL.md ~/.claude/skills/<nev>/SKILL.md
   ```

---

## 5. GitHub-műveletek

- A `gh` CLI ebben a checkoutban **az upstreamet (`Szotasz/marveen`) tekinti alapnak**,
  ezért minden parancshoz kell a `--repo GuestGuru/marveen`. Enélkül a `gh pr create`
  idegen repóba nyitna PR-t, és félrevezető hibával hasal el.
- **A boxon futó ágensnek nincs és ne is legyen `gh`-ja.** A botok GitHub-hozzáférése
  kizárólag a gg-mcp `github_*` tooljain át mehet, mert a jogosultsági kapu ott van.
  Ha GitHub-műveletre van szükséged, azt kérd, ne CLI-t telepíts.
- ✅ **A saját javításodat MA már fel tudod tolni** (IT-461, 2026-08-02). Eddig a lánc
  első lépése hiányzott: a `github_open_pr` csak LÉTEZŐ remote ághoz tud PR-t nyitni,
  `git push` pedig nincs (nincs credential helper). A `github_commit` egy hívásból
  létrehozza az ágat és feltolja a commitot:

  ```
  github_commit(repo: "GuestGuru/marveen", ag: "fix/valami",
                uzenet: "fix: …",
                fajlok: [{ path: "src/x.ts", content: "<a TELJES új tartalom>" }])
  → { ag, commit, url }   majd:  github_open_pr(repo: …, head: "fix/valami", …)
  ```

  ⚠️ A fájl **teljes új tartalmát** kell megadni, nem diffet. Az ágnév kötelező
  előtaggal indul (`fix/`, `feat/`, `chore/`, …), a `main` és a többi védett ág soha
  nem írható közvetlenül, force push pedig nincs — a meglévő ágra ráfűz.
  ⚠️ Futtatható fájlnál (szkript) `futtathato: true` kell, különben elveszti a
  futtatási jogát.

  Ez azt is jelenti, hogy **nem kell lokálisan foltozni**: a `src/update-preflight.ts`
  dirty-tree ága megtagadná a frissítést, ha el nem kommitolt változás marad a
  checkoutban.
