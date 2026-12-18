# soyo-schedule

郑州大学课表 App。教室墙上的那张格子表，搬进手机里。

从郑大教务导入课表，打开就能看当前课程、下一节课和教室。无需注册 soyo 账号，课表、考试和待办保存在本机。网页导入适配郑州大学教务系统，其他用户也可手填课程。

## 功能

- **课表**　左右滑动换周，点周次跳转。点日期查看全天安排和空档，点课块看详情，长按编辑，点空格添加课程或待办。深色模式跟随系统。
- **导入核对**　导入前列出新增、取消、时间和教室变化。实验课按周显示教师和教室。同学期默认保留手填课程、颜色和本版起记录的手动编辑。旧版没有逐项编辑记录，确认导入前请核对。
- **课前提醒**　可调整提前量，按未来 21 天、最多 60 条滚动排期。设置中显示系统确认的下一条，部分失败可重试。天气只用于当天课程。
- **明日预告**　开启课前提醒后，可选每晚 21 点预告明日安排。在课程表单里记录要带的物品。次日无课且没有启用的考试时跳过。
- **考试与待办**　设置中可添加考试、开启首页倒计时和考前提醒。待办继续按日期管理。
- **找空闲**　把选定周的忙闲码分享给同作息的同学，粘贴对方的码查看共同空课节次。仅编码这周的日期、节次数与有课时段，考试和待办另行核对。
- **备份与换机**　在「设置 → 课表备份与学期」恢复上一版、新建或切换学期、导入导出 JSON。文件明文包含当前课表、历史学期、考试和待办，请妥善保管。
- **Android 桌面小组件**　调整尺寸，分别查看下一节、当天剩余课程和今明两天的课。
- **学期回顾**　按周、课程和教室统计，查看每日热力图和满课天数。手机端可以分享回顾图片。
- **钟楼四季**　校园插画随季节更换，系统切到深色模式时显示对应夜景。中秋和元旦有专属画面。课表标题旁的纸飞机、书本和星光分别代表开学、期中和期末。
- **其他**　应用内更新和自愿赞助。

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
npm run check    # 依次运行 lint、类型检查和回归测试
```

## 发布（维护者）

1. 同步 `app.json` 的 `expo.version` 和 `android.versionCode`、`package.json` 和 `package-lock.json` 的项目版本，以及 `android/app/build.gradle` 的 `versionCode` 和 `versionName`。
2. 出包：`cd android && ./gradlew assembleRelease`，把产物放到 `dist/soyo-<版本>.apk`。
3. 在项目根目录运行 `npm run verify:apk`。脚本检查版本、包名、签名和 ARM 架构，输出文件大小及 SHA-256。也可用 `npm run verify:apk -- <本地APK路径>` 指定文件。
4. GitHub（主源）：`gh release create v<版本> dist/soyo-<版本>.apk --notes-file out/release-notes-<版本>.txt`。
5. Gitee（国内下载源，仓库 `catmiao58/soyo-schedule`）：

   ```bash
   $env:GITEE_TOKEN = '你的私人令牌'   # 勾 projects 权限；也可写进项目根的 .env.local（已被 .gitignore 忽略）
   node scripts/publish-gitee.mjs     # 自动读 app.json 的版本，建发行版并上传 APK
   ```

应用内的更新检查会同时问两个源，取版本最新的一方；版本相同时下载地址优先用 Gitee，Gitee 连不上再落回 GitHub。Gitee 没建仓库也不影响——那边 404 就会跳过。

## 许可

[MIT](LICENSE)

## 说明

课表来自郑大教务系统的公开网页，导入时用的是你自己的登录状态，应用不保存账号密码。

天气默认向 [Open-Meteo](https://open-meteo.com/) 发送郑大校园的固定坐标。手动开启所在地天气后才请求前台定位，查询时会发送保留两位小数的经纬度。设备坐标不写入课表或换机文件。

「钟楼四季」使用为 soyo 生成的校园水彩插画，存放在 `assets/campus/`，离线可用。旧版 `assets/skins/` 的照片来自 Wikimedia Commons，原图为公有领域或 CC0，作者为 Ted Moravec（树）和 Emily Morter（雪林）。

开发版网页端想看满一周的示范课表（真机永远是空课表起步），地址后面加 `?demo=1`；再加 `&heads=1&weather=rain` 能直接看顶端提醒卡的展开态。

