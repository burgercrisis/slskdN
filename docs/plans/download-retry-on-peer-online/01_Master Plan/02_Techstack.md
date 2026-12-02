# 02 — Tech Stack

## Backend (existing, no new dependencies)

- **Runtime:** .NET 11 (`net11.0`), C# with nullable enabled, file-scoped namespaces.
- **Web:** ASP.NET Core MVC controllers, `Asp.Versioning` (`api/v0`), `AuthPolicy`/`AuthRole`.
- **Options:** `IOptionsMonitor<slskd.Options>` + `IOptionsSnapshot<Options>`; attributes
  `[Argument]`, `[EnvironmentVariable]`, `[Description]`, `[Range]`.
- **Persistence:** EF Core (`TransfersDbContext`), Serilog, `AtomicFileWriter` for JSON state.
- **Background:** `Microsoft.Extensions.Hosting.BackgroundService`.
- **Soulseek client:** `ISoulseekClient`, `UserStatusChanged`, `UserPresence`, `SoulseekClientStates`.

## Frontend (existing)

- **Framework:** React 18 (JSX), Semantic UI React (`Popup`, `Icon`, `Segment`).
- **State:** local `useState` + `useEffect`; `AppContext` for `options`.
- **API:** `src/web/src/lib/api.js` (axios).
- **i18n:** `lib/interfaceLocale.js` (`interfaceText`, `useInterfaceLanguage`,
  `interfaceTextProps`); catalogs in `src/web/public/locales/<lang>.json`.
- **Toasts:** `react-toastify` (as used in `TransferManager.jsx`).
- **Tests:** Vitest + React Testing Library (`*.test.jsx`, `*.test.js`).

## Patterns to mirror

- Runtime toggle + JSON persistence: `AutoReplaceBackgroundService`.
- Controller enable/disable/status: `AutoReplaceController`.
- Frontend chip + lib: `autoReplace.js` + Auto-Replace chip in `TransfersHeader.jsx`.
- Username-scoped retry: extend `StreamAutoRetryCandidatesAsync` with an optional username filter.