# soyo-schedule

郑州大学课表 App。教室墙上的那张格子表，搬进手机里。

只做一件事：**把教务系统的课表导入手机，上课前提醒你**。没有账号、没有云端，数据只存在这台手机上。

> 专门给郑州大学的学生做的，其他地方用不了 —— 导入功能是照着郑大教务系统（兰途）的网页写的。

## 功能

- **导入课表**：打开应用内的教务网页，登录后自动抓课表，不用手抄（支持单双周）
- **课前提醒**：本地通知，提前 5～60 分钟响铃 + 震动（不联网也能响）
- **周视图**：左右滑动换周，点课块看详情，长按直接改，点空白格加课或待办
- **待办**：除了课，还能记作业和事；按逾期 / 今天 / 后续 / 已完成分好
- **桌面小组件**：今天的课放在桌面上，点卡片直接打开
- **应用内更新**：启动时自动检查新版本，设置页也能手动查

## 安装

到 [Releases](https://github.com/58catmiao/soyo-schedule/releases) 下载最新的 `soyo-*.apk`，点开安装。

> 安卓会提示「未知来源应用」，允许一次即可。签名不会再变，之后的新版本直接覆盖安装，课表会留着。

## 自己编译

```bash
npm install
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

产物在 `android/app/build/outputs/apk/release/app-release.apk`。

> 想自己签名的话，在 `android/keystore.properties` 里填 `storeFile` / `storePassword` / `keyAlias` / `keyPassword`，没有这个文件时会退回 debug 签名。

开发调试：

```bash
npm start        # 手机上装 Expo Go，扫码
npm run web      # 浏览器里看界面（通知和小组件只有手机上有）
npx tsc --noEmit # 类型检查
npx eslint .     # 代码检查
```

## 发布（维护者）

1. 版本号改三处：`app.json` 的 `expo.version` / `versionCode`、`package.json` 的 `version`、`android/app/build.gradle` 的 `versionCode` / `versionName`。
2. 出包：`cd android && ./gradlew assembleRelease`，把产物放到 `dist/soyo-<版本>.apk`。
3. GitHub（主源）：`gh release create v<版本> dist/soyo-<版本>.apk --notes-file out/release-notes-<版本>.txt`。
4. Gitee（国内下载源，仓库 `catmiao58/soyo-schedule`）：

   ```bash
   $env:GITEE_TOKEN = '你的私人令牌'   # 勾 projects 权限；也可写进项目根的 .env.local（已被 .gitignore 忽略）
   node scripts/publish-gitee.mjs     # 自动读 app.json 的版本，建发行版并上传 APK
   ```

应用内的更新检查会同时问两个源，取版本最新的一方；版本相同时下载地址优先用 Gitee，Gitee 连不上再落回 GitHub。Gitee 没建仓库也不影响——那边 404 就会跳过。

## 许可

[MIT](LICENSE)

## 说明

课表来自郑大教务系统的公开网页，导入时用的是你自己的登录状态，应用不保存账号密码。

