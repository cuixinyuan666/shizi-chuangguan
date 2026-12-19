# 小学生识字闯关 🌟

看汉字 → 选出正确的**拼音和声调** → 一轮 10 个字全部一次答对，就联网播放约 1 分钟的**奖励小视频**；视频结束自动进入下一轮，无限循环练习。

- 📱 移动端优先，大字号、大按钮，适合小学生
- 🔊 点汉字可听读音（依赖系统中文语音；无声时自动静音）
- 🎯 选项含「同音节不同声调」干扰项，重点练声调
- 🌐 奖励视频地址可在「设置」里更换；断网或加载失败会自动播放庆祝动画
- 📲 既是网页，也能「添加到主屏幕」当 App，还能编译成安卓 APK

---

## 一、直接当网页用

### 方式 A：本地服务器（推荐，PWA / 视频最稳）
```bash
cd 本项目目录
node serve.js          # 或其他静态服务器，如：python3 -m http.server 8080
# 浏览器打开 http://localhost:8080
```

### 方式 B：手机上当 App（PWA）
1. 用手机浏览器打开上面的网址（需通过局域网 IP 或部署到公网/HTTPS）。
2. 安卓 Chrome：点右上角「⋮」→ **添加到主屏幕**；iOS Safari：**分享 → 添加到主屏幕**。
3. 桌面上出现「识字闯关」图标，点开即全屏运行，可离线使用（奖励视频需联网）。

> 直接双击 `index.html` 也能玩，但 Service Worker（离线缓存）和个别浏览器的跨域限制需要在 http(s) 下才完整。

---

## 二、编译成安卓 APP（APK）

基于 [Capacitor](https://capacitorjs.com/)，把同一套网页打包成原生安卓应用。

### 1. 安装依赖（只需一次）
```bash
npm install
```

### 2. 生成 www/ 资源并同步
```bash
npm run build        # 把网页复制到 www/
npx cap sync android   # 同步到安卓原生工程（首次会生成 android/ 目录）
```
> 若尚未添加安卓平台，先执行一次：`npx cap add android`

### 3. 用 Android Studio 构建 APK
```bash
npx cap open android
```
在 Android Studio 里：**Build → Build Bundle(s) / APK(s) → Build APK(s)**，
生成的 APK 在 `android/app/build/outputs/apk/debug/` 下，传到手机安装即可。
（构建 APK 需要本机安装 Android SDK / Android Studio。）

之后每次修改网页后，重新 `npm run build && npx cap sync android` 即可。

---

## 三、奖励小视频

- 默认使用公开示例视频 `https://media.w3.org/2010/05/sintel/trailer.mp4`（联网加载）。
- 想换成更可爱的幼儿动画：点界面右上角 **⚙️ 设置**，粘贴一个以 `.mp4` 结尾的公开网址并保存。
  - 公共领域卡通可到 Internet Archive「PD Cartoon Collection」等站点获取直链。
  - 家长也可把自家视频文件放到服务器，填入其网址。
- 若网络不可用或视频加载超时（12 秒），会自动播放内置**庆祝动画**（彩带 + 语音「你真棒」），保证孩子始终有正向反馈。

> 提示：浏览器自动播放带声音的视频通常需要在用户先点击过页面后才允许。本应用开始按钮即是一次点击，正常情况下奖励视频可带声音自动播放；若被拦截会自动静音重试并开放控件。

---

## 四、扩展字库

所有汉字集中在 `js/data.js` 的 `HANZI_DATA` 数组：
```js
{ word: "字", py: "zì", mean: "汉字" }
```
- `word`：汉字
- `py`：带声调的拼音（声调由拼音里的声调符号自动识别，无需另标）
- `mean`：简单释义（答错揭示时显示）

增删条目后刷新页面即可生效；一轮默认抽取 10 个字（见 `js/app.js` 中 `WORDS_PER_ROUND`）。

---

## 目录结构
```
index.html              入口页面
css/style.css           样式（移动端优先）
js/data.js              汉字词库
js/app.js               闯关 / 奖励 / 设置逻辑
manifest.webmanifest    PWA 配置
sw.js                   Service Worker（离线缓存）
assets/                 图标
serve.js                本地预览服务器
build-www.js            复制资源到 www/（供 Capacitor 使用）
capacitor.config.json   Capacitor 配置
package.json            依赖与脚本
```
