This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## 本项目的实际情况（覆盖下面模板里的通用建议）

- 入口是根目录 `App.tsx` 单入口 + 自己写的底部 tab，**没有用 Expo Router**，也没有 `src/app/`。上文的 Router 一节不适用。
- 不出 EAS 云构建：本地 `android/` 用 `gradlew assembleRelease` 出 APK，产物放 `dist/`。`android/`、`ios/` 不进 git。
- **`npx expo lint` 在 SDK 58 + ESLint 9 下会误报 `requires ESLint version 8.57.0 or greater`**（版本判断有 bug）。用 `npx eslint .` 代替。

## 位置与出包（2026-12-08 起）

- 项目在 `E:\dsh_workfile\soyo-schedule\`。此前搬过两次：`E:\dsh_workfile\soyo` → `dsupdate\soyo` → 现在这里。
- **搬目录后第一次 Android 构建前先删 `android\app\.cxx`**（CMake 缓存里烤着旧绝对路径，不清会莫名失败）。
- 签名 keystore **不在本目录**：`soyo-schedule\.secrets\keystore\`（已 gitignore）。丢了就再也发不出能覆盖升级的新版本。
- 出包环境：`JAVA_HOME=E:\Android\jdk17`、`ANDROID_HOME=E:\Android\Sdk`；`android\local.properties` 写 `sdk.dir=E\:\\Android\\Sdk`；`cd android; .\gradlew.bat assembleRelease`（首次全量约 9 分钟），产物 `dist\`。
- 状态台账：`docs\STATE.md`（版本、tag、Release、已踩的坑）；旧更新库的说明留在 `docs\README-dsupdate.md`。
- **发布/运维脚本在 `scripts\`**：`check-ci.mjs`、`open-pr.mjs`、`merge-pr.mjs`、`schedule-status.mjs`、`fix-schedule-path.mjs`（都从旧的更新库并过来）。
- **密钥在 `.secrets\`**（keystore + npm 恢复码），已在 `.gitignore` 里，别提交、别外传。

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx eslint .                # lint（expo lint 在 SDK 58 下是坏的，见上）
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
