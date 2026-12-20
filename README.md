# 识字闯关 · 课文版 + 数学专项练习 🌟

面向小学生的识字与数学练习应用：课文点字听发音、看拼音、每课拼音测试、智能复习；配套 1~4 年级数学专项练习。纯静态前端（PWA）+ Capacitor 5 安卓工程。

- 📖 **课文识字**：一年级上下册课文，点任意汉字弹出拼音与组词；先读单字，紧随连读“组词的X”（如“天”→“天空的天”），发音自动多源切换并预加载下一段
- 🧪 **拼音测试**：看汉字选拼音与声调（含同音节不同声调干扰项），一轮 10 字全对或累计答对 20 字解锁奖励
- 📌 **智能复习**：点字、答错、答对都会更新掌握度，优先复习薄弱字
- ➕ **数学专项（1~4 年级）**：25 个专项章节、544 道选择题（含判断与看图题），支持章节练习、随机闯关 10 题、错题本、读题、点题干汉字发音与组词
- 🏆 **奖励中心**：奖励视频（支持续播/已看过滤）或内置小游戏，数学闯关一次答对 8 题及以上也可领取奖励
- 🔊 **答题音效**：消消乐式连击音随连对次数升高，搭配离线英文播报（First Blood / Amazing / Unbelievable / Unstoppable / Legendary 等），答错有柔和提示音 + Oops / Try Again
- 🔊 **发音优化**：自定义多音字拼音；安卓 APP 端通过 CapacitorHttp + IndexedDB 本地缓存已加载音频，二次点击不再等待网络

---

## 一、直接当网页用

```bash
cd 本项目目录
node serve.js          # 或 python3 -m http.server 8080
# 浏览器打开 http://localhost:8080
```

手机浏览器打开后可“添加到主屏幕”当 PWA 使用；Service Worker 预缓存应用外壳与轻量小游戏，离线可玩（奖励视频与首次发音需联网）。

---

## 二、编译成安卓 APP（APK）

基于 [Capacitor](https://capacitorjs.com/)：

```bash
npm install
npm run build          # 生成 www/
npx cap sync android   # 同步到安卓工程
```

然后用 Android Studio 打开 `android/` 构建 APK，或命令行：

```bash
cd android && ./gradlew assembleDebug
# 产物：android/app/build/outputs/apk/debug/app-debug.apk
```

---

## 三、功能说明

### 数学专项
- 按年级分 4 个标签，每个年级 6 个专项章节（共 24 个）：
  - 一年级：20以内加减法、100以内加减法、数的认识与找规律、几和第几、认识图形、认识人民币、认识钟表
  - 二年级：表内乘除法、混合运算与两步应用题、万以内数的认识、长度/质量/时间、角与图形运动、搭配与推理
  - 三年级：多位数乘除法、分数与小数的初步认识、周长与面积、年月日与24时计时法、集合与搭配、估算与解决问题
  - 四年级：大数的认识、三位数乘两位数与除数是两位数的除法、四则运算与运算定律、小数的意义与加减法、角/平行/三角形/四边形、平均数/统计图/鸡兔同笼
- 所有题目均为选择题（判断题即“对/错”两个选项，看图题在图下选择）；答完自动跳下一题（答对 2 秒、答错 4 秒，也可随时点“下一题”）
- 题干每个汉字可点击查看拼音、组词并连读；顶部“读题”可朗读整题
- 每道题记录对错，错题自动进入错题本，答对后移出
- 随机闯关 10 题：全对 3 星、答对 8 题 2 星并可领取奖励
- 认识人民币：硬币（1元/5角/1角/5分）与纸币（5/10/20/50/100元）看图认面值、硬币组合、元角分换算、购物找零
- 认识钟表：整时与半时看图认时间、时针分针特点、走过时间与简单经过时间

### 发音链路
- 主逻辑：`js/app.js` 中 `loadAudio / playPrepared / speakSequence`
- 音源：有道（type=2 / type=1）→ 百度 gettts → 系统 TTS 兜底；可用音源记忆持久化到 `localStorage`
- 安卓 APP 端首次联网播放成功后后台缓存到 IndexedDB，后续直接本地播放

### 数据与备份
- 学习记录、奖励进度、数学答题记录、发音偏好均保存在浏览器 `localStorage`
- 设置页支持导出/导入学习记录 JSON；重置学习记录会同步清空数学错题记录

---

## 四、目录结构

```
index.html              入口页面
css/style.css           样式（移动端优先）
js/lessons.js           课文数据（含拼音）
js/words.js             组词与拼音库
js/progress.js          学习进度 / 复习策略 / 奖励进度 / 备份
js/app.js               主逻辑：课文、点字发音、测试、奖励、设置
js/math.js              数学题库：MATH_TOPICS（25 专项）+ MATH_QUESTIONS（544 题）
js/math-app.js          数学界面逻辑：专项/章节/随机闯关/错题本/读题/结算
assets/announcer/       离线英文答题播报音效（First Blood / Unbelievable / Oops 等）
games/                  内置小游戏（hanzi-slider、hanzi-study、math-games、snake、tetris）
videos/                 本地奖励视频
android/                Capacitor 安卓工程
sw.js                   Service Worker 离线缓存
serve.js                本地预览服务器
build-www.js            复制资源到 www/（供 Capacitor 使用）
```