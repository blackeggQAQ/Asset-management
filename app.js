// app.js
App({
  onLaunch() {
    // 初始化本地存储的资产列表（如果为空则不覆盖）
    const assets = wx.getStorageSync('assets');
    if (!Array.isArray(assets)) {
      wx.setStorageSync('assets', []);
    }
  },
  globalData: {}
});
