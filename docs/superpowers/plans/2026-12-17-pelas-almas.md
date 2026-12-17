# Pelas Almas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** App Android/iOS "Pelas Almas" that shows the day's penances (screen + widget), schedules reminders, and warns when a chosen app is opened on a restriction day, with rules fetched from a JSON file in this repo.

**Architecture:** Expo (TypeScript) app in `pelas-almas/`. All logic (liturgical calendar, rules evaluation, notification list) is pure TS with Jest tests. The app writes a precomputed "next 60 days" JSON into native shared storage (iOS App Group / Android SharedPreferences); the native widgets, the iOS App Intent and the Android monitor service only read that JSON, so no rules logic is duplicated in Swift/Kotlin.

**Tech Stack:** Expo SDK (latest), expo-router, expo-notifications, @react-native-async-storage/async-storage, @bacons/apple-targets (iOS widget + App Intent target), a local Expo module `modules/compartilhado` (Swift + Kotlin), Jest (jest-expo).

**Spec:** `docs/superpowers/specs/2026-12-17-pelas-almas-design.md`

## Global Constraints

- App name: `Pelas Almas`; all UI copy in Brazilian Portuguese.
- Rules URL: `https://raw.githubusercontent.com/mathrs/nosotros-app/main/regras/regras.json`; a bundled copy of the same file ships in the app.
- Weekdays: 0 = domingo … 6 = sábado.
- Rule types: `sempre`, `dias_semana`, `exceto_festas` only.
- Sweets allowed on solenidades and festas (grau festa); not on plain Sundays or octave days.
- Brazil transfers: Epifania → Sunday 2–8 Jan; Ascensão → Easter+42; Pedro e Paulo → Sunday 28 Jun–4 Jul; Assunção → Sunday 15–21 Aug; Todos os Santos → Sunday 1–7 Nov.
- No app blocking, no password, no login, no server.
- Android warning: at most once per app every 10 minutes; monitor service runs only on days with an `avisoApps` rule.
- iOS warning action does nothing on non-restriction days.

## Review Focus

- Invalid or partial `regras.json` pushed by the coordination → app keeps last good rules (test in Task 3).
- Device offline on first launch → bundled rules used (test in Task 3).
- Solemnity collisions in Lent/Holy Week (2027: Anunciação 25/03 is Quinta-feira Santa → moves to 05/04) → correct date (test in Task 1).
- Rules year changes (Dec 31 → Jan 1) → calendar recomputed for the new year (test in Task 2: `penitenciasDoDia` for 2028-01-01).
- iOS allows only 64 pending local notifications → scheduling window capped (test in Task 4).

---

### Task 1: Expo scaffold + liturgical calendar

**Files:**
- Create: `pelas-almas/` (via `npx create-expo-app@latest pelas-almas --template default`, then remove the template's example screens)
- Create: `pelas-almas/src/calendario.ts`
- Test: `pelas-almas/src/calendario.test.ts`

**Interfaces:**
- Produces: `type Festa = { data: string /* YYYY-MM-DD */, nome: string, grau: 'solenidade' | 'festa' }`; `pascoa(ano: number): string`; `festasDoAno(ano: number): Festa[]` (sorted by date).

- [ ] **Step 1: Write failing tests**

```ts
import { pascoa, festasDoAno } from './calendario';
const em = (ano: number, nome: string) => festasDoAno(ano).find(f => f.nome === nome)?.data;
test('páscoa', () => { expect(pascoa(2027)).toBe('2027-03-28'); expect(pascoa(2028)).toBe('2028-04-16'); });
test('móveis do Brasil 2027', () => {
  expect(em(2027, 'Epifania do Senhor')).toBe('2027-01-03');
  expect(em(2027, 'Ascensão do Senhor')).toBe('2027-05-09');
  expect(em(2027, 'Corpus Christi')).toBe('2027-05-27');
  expect(em(2027, 'São Pedro e São Paulo')).toBe('2027-07-04');
  expect(em(2027, 'Assunção de Nossa Senhora')).toBe('2027-08-15');
  expect(em(2027, 'Todos os Santos')).toBe('2027-11-07');
  expect(em(2027, 'Cristo Rei')).toBe('2027-11-21');
});
test('anunciação na Semana Santa vai para segunda após o 2º domingo da Páscoa', () => {
  expect(em(2027, 'Anunciação do Senhor')).toBe('2027-04-05');
});
test('festas fixas', () => {
  expect(festasDoAno(2027).find(f => f.data === '2027-08-06')).toMatchObject({ nome: 'Transfiguração do Senhor', grau: 'festa' });
  expect(em(2027, 'Nossa Senhora Aparecida')).toBe('2027-10-12');
});
test('2027 tem entre 40 e 50 dias', () => { const n = festasDoAno(2027).length; expect(n).toBeGreaterThanOrEqual(40); expect(n).toBeLessThanOrEqual(50); });
```

- [ ] **Step 2: Run** `cd pelas-almas && npx jest src/calendario` → FAIL (module not found).
- [ ] **Step 3: Implement** `pascoa` (anonymous Gregorian algorithm) and `festasDoAno`.
  Solenidades: Santa Maria Mãe de Deus 01/01; Epifania; São José 19/03; Anunciação 25/03; Páscoa; Ascensão; Pentecostes (+49); Santíssima Trindade (+56); Corpus Christi (+60); Sagrado Coração de Jesus (+68); Natividade de São João Batista 24/06; São Pedro e São Paulo; Assunção; Nossa Senhora Aparecida 12/10; Todos os Santos; Cristo Rei (Sunday before 1st Advent Sunday); Imaculada Conceição 08/12; Natal 25/12.
  Festas: Batismo do Senhor (Sunday after Epifania; Monday if Epifania is 7 or 8 Jan); Conversão de São Paulo 25/01; Apresentação do Senhor 02/02; Cátedra de São Pedro 22/02; São Marcos 25/04; São Filipe e São Tiago 03/05; São Matias 14/05; Visitação de Nossa Senhora 31/05; São Tomé 03/07; Santa Maria Madalena 22/07; São Tiago 25/07; Transfiguração do Senhor 06/08; São Lourenço 10/08; São Bartolomeu 24/08; Natividade de Nossa Senhora 08/09; Exaltação da Santa Cruz 14/09; São Mateus 21/09; Santos Arcanjos 29/09; São Lucas 18/10; São Simão e São Judas 28/10; Dedicação da Basílica do Latrão 09/11; Santo André 30/11; Santo Estêvão 26/12; São João Evangelista 27/12; Santos Inocentes 28/12; Sagrada Família (Sunday in 26–31 Dec, else 30/12).
  Transfers: São José in Holy Week → Saturday before Palm Sunday, on a Lent Sunday → Monday; Anunciação in Holy Week or Easter octave → Monday after Easter+7, on a Lent Sunday → Monday; Imaculada on a Sunday → 09/12.
  `// shortcut: festas que caem em domingo comum continuam contando; mudar se a coordenação pedir.`
- [ ] **Step 4: Run** tests → PASS.
- [ ] **Step 5: Commit** `git add pelas-almas && git commit -m "Pelas Almas: projeto Expo e calendário litúrgico"`

### Task 2: Rules model and `penitenciasDoDia`

**Files:**
- Create: `regras/regras.json` (exactly the 2027 example from the spec), `pelas-almas/src/regras.ts`
- Test: `pelas-almas/src/regras.test.ts`

**Interfaces:**
- Consumes: `festasDoAno`, `Festa`.
- Produces: `type Regras` (shape of spec JSON); `validarRegras(x: unknown): Regras | null`; `type Dia = { data: string, festa: Festa | null, penitencias: { id: string, titulo: string, texto?: string }[], avisoApps: boolean }`; `penitenciasDoDia(data: string, regras: Regras): Dia`; `festasComAjustes(ano, regras): Festa[]` (applies `festasExtras` `{data,nome}` and `festasRemovidas` `[data]`).

- [ ] **Step 1: Failing tests** (load `../../regras/regras.json`):
  - `2027-12-09` (Thursday): penitencias ids include `redes`, `doces`, `chocolate`; `avisoApps === true`; `festa === null`.
  - `2027-12-08`: `festa.nome === 'Imaculada Conceição'`; `doces` entry has `texto === 'Hoje é Imaculada Conceição: doces e refrigerante permitidos.'`.
  - `2027-12-10` (Friday): includes `chao`, `avisoApps === false`.
  - `2028-01-01`: `festa.nome === 'Santa Maria Mãe de Deus'` (year rollover).
  - `festasExtras: [{data:'2027-03-10', nome:'Padroeiro'}]` → that day has festa Padroeiro; `festasRemovidas:['2027-08-10']` → no festa.
  - `validarRegras({ano:2027})` → `null`; `validarRegras` of the bundled file → not null; unknown `tipo` → `null`.
- [ ] **Step 2: Run** `npx jest src/regras` → FAIL.
- [ ] **Step 3: Implement.** On a festa day the `doces` item stays in the list with `texto` from `textoLiberado` (`{festa}` replaced).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit.**

### Task 3: Rules loading (remote + cache + bundled)

**Files:**
- Create: `pelas-almas/src/carregarRegras.ts`; Test: `pelas-almas/src/carregarRegras.test.ts`

**Interfaces:**
- Consumes: `validarRegras`, `Regras`.
- Produces: `carregarRegras(fetchFn = fetch, storage = AsyncStorage): Promise<{ regras: Regras, atualizadoEm: string | null }>` — returns cache or bundled immediately-usable value after trying the network; cache key `regras`.

- [ ] **Step 1: Failing tests** with fake fetch/storage: network valid → stored and returned; network invalid JSON → cached value returned and cache untouched; network throws + empty cache → bundled rules, `atualizadoEm === null`.
- [ ] **Step 2–4:** run (FAIL), implement, run (PASS).
- [ ] **Step 5: Commit.**

### Task 4: Notification list + scheduling

**Files:**
- Create: `pelas-almas/src/notificacoes.ts`; Test: `pelas-almas/src/notificacoes.test.ts`

**Interfaces:**
- Consumes: `penitenciasDoDia`, `festasComAjustes`, `Regras`.
- Produces: `notificacoesProximas(regras: Regras, inicio: Date, max = 60): { quando: Date, texto: string }[]` (sorted, only future, capped at `max`); `reagendar(regras)` — cancels all, schedules list with expo-notifications.

- [ ] **Step 1: Failing tests** from `2027-12-06T12:00`: contains Thursday `2027-12-09 07:00` "Hoje é quinta: sem redes sociais, pelas almas."; Friday `2027-12-10 21:00` "Hoje é noite de dormir no chão."; eve `2027-12-07 20:00` "Amanhã é Imaculada Conceição: doces permitidos."; Sunday chocolate `2027-12-12 10:00`; length ≤ 60; nothing before `inicio`.
- [ ] **Step 2–4:** run, implement, run.
- [ ] **Step 5: Commit.**

### Task 5: Screens (Hoje, Configurar avisos, Sobre) + app wiring

**Files:**
- Create: `pelas-almas/app/_layout.tsx` (tabs), `app/index.tsx` (Hoje), `app/avisos.tsx`, `app/sobre.tsx`, `pelas-almas/src/useRegras.ts`
- Modify: `pelas-almas/app.json` (name `Pelas Almas`, slug `pelas-almas`, scheme `pelasalmas`, bundle/package id `com.jovenssarados.pelasalmas`)

**Interfaces:**
- Consumes: `carregarRegras`, `penitenciasDoDia`, `reagendar`, and (from Task 6) `salvarResumo`.
- Produces: `useRegras(): { regras, atualizadoEm }` — on load: `carregarRegras` → `reagendar` → `salvarResumo(proximosDias(regras, hoje, 60))`.

- [ ] **Step 1:** Hoje shows date (pt-BR long), festa banner if any, list of penitências with `texto`.
- [ ] **Step 2:** Avisos: per `Platform.OS`. iOS text: "1. Abra o app Atalhos → Automação → Nova automação. 2. Escolha 'App', selecione o app (ex.: Instagram) e marque 'For aberto' e 'Executar imediatamente'. 3. Toque em 'Nova ação em branco', busque 'Avisar penitência' (Pelas Almas) e conclua. 4. Repita para cada app." + button `Linking.openURL('shortcuts://')`. Android: button "Permitir acesso ao uso" (`abrirConfigAcessoUso()`), list of installed apps with switches (`listarApps()`, `salvarAppsEscolhidos()`) from Task 8.
- [ ] **Step 3:** Sobre: "Regras de {ano}", "Atualizadas em {atualizadoEm ou 'versão do app'}".
- [ ] **Step 4: Verify** `npx expo export --platform web` builds without TS errors (`npx tsc --noEmit` passes); `npx jest` all green.
- [ ] **Step 5: Commit.**

### Task 6: Shared summary module (TS side + iOS/Android storage)

**Files:**
- Create: `pelas-almas/src/resumo.ts`, `pelas-almas/modules/compartilhado/` (Expo module: `index.ts`, `ios/CompartilhadoModule.swift`, `android/.../CompartilhadoModule.kt`, `expo-module.config.json`)
- Test: `pelas-almas/src/resumo.test.ts`

**Interfaces:**
- Produces: `proximosDias(regras, inicio: Date, n: number): Dia[]`; `salvarResumo(dias: Dia[]): void` → native writes JSON string to App Group `group.com.jovenssarados.pelasalmas` key `resumo` (iOS, then `WidgetCenter.shared.reloadAllTimelines()`) / SharedPreferences `pelasalmas` key `resumo` (Android, then broadcasts widget update). Kotlin also exposes `listarApps(): {pacote,nome}[]` (launcher-intent query via `<queries>`), `salvarAppsEscolhidos(pacotes: string[])`, `abrirConfigAcessoUso()`, implemented in Task 8.
- JSON contract read by all native code: `Dia[]` exactly as in Task 2.

- [ ] **Step 1: Failing test:** `proximosDias(regras, 2027-12-06, 60)` has 60 entries, first `2027-12-06`, last `2028-02-03`.
- [ ] **Step 2–4:** run, implement, run.
- [ ] **Step 5: Commit.**

### Task 7: iOS widget + "Avisar penitência" App Intent

**Files:**
- Create: `pelas-almas/targets/widget/expo-target.config.js` (type `widget`, App Group entitlement), `targets/widget/Widget.swift`, `targets/widget/AvisarPenitencia.swift`
- Modify: `pelas-almas/app.json` (plugin `@bacons/apple-targets`, App Group entitlement on main app)

**Interfaces:**
- Consumes: App Group JSON `resumo` (`Dia[]`).

- [ ] **Step 1:** Widget (small + medium): today's `Dia` → date, festa line, up to 4 `titulo`s; timeline entry today + next midnight. Missing data → "Abra o Pelas Almas".
- [ ] **Step 2:** `AppIntent` titled "Avisar penitência", `openAppWhenRun = false`: if today's `avisoApps` → `.result(dialog: "Hoje é dia de penitência pelas almas: {titulo da regra com avisoApps}.")`; else `.result()` silently. Expose through `AppShortcutsProvider`.
- [ ] **Step 3: Verify** on a Mac: `npx expo prebuild -p ios && xcodebuild` builds; in Simulator the widget shows today; Shortcuts lists "Avisar penitência". (Cannot run in this Linux container — note it in the handoff.)
- [ ] **Step 4: Commit.**

### Task 8: Android widget + usage monitor

**Files:**
- Create in `pelas-almas/modules/compartilhado/android/`: `HojeWidget.kt` (AppWidgetProvider + RemoteViews layout `res/layout/widget_hoje.xml`), `MonitorService.kt` (foreground service, type `specialUse`), `AgendadorMonitor.kt` (AlarmManager at 00:01 daily + BOOT_COMPLETED receiver), manifest entries (`PACKAGE_USAGE_STATS`, `FOREGROUND_SERVICE`, `POST_NOTIFICATIONS`, `RECEIVE_BOOT_COMPLETED`, `<queries>` launcher intent).

**Interfaces:**
- Consumes: SharedPreferences `resumo` (`Dia[]`), `appsEscolhidos` (string set).

- [ ] **Step 1:** Widget renders the same as iOS widget; updated on `salvarResumo` broadcast and at midnight.
- [ ] **Step 2:** `AgendadorMonitor` starts `MonitorService` only if today's `avisoApps`; service stops at midnight. Persistent notification: "Penitência pelas almas ativa hoje".
- [ ] **Step 3:** Service polls `UsageStatsManager.queryEvents` every 3 s for `ACTIVITY_RESUMED`; chosen package → notification "Hoje é quinta: penitência pelas almas." keyed per package, suppressed for 10 min (pure helper `deveAvisar(ultimo: Long?, agora: Long): Boolean` with a JUnit test: null → true, 9 min → false, 10 min → true).
- [ ] **Step 4: Verify** `npx expo prebuild -p android && cd android && ./gradlew assembleDebug testDebugUnitTest`; on a device: grant usage access, pick Instagram, set date to a Thursday, open Instagram → one notification.
- [ ] **Step 5: Commit.**
