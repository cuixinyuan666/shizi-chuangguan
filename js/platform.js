/* 平台标记：手机版默认按普通网页运行；TV APK 使用同名资源覆盖为 true。浏览器测试可加 ?tv=1 */
window.__TV_EDITION__ = window.__TV_EDITION__ === true || /[?&]tv=1(?:&|$)/.test(location.search);
