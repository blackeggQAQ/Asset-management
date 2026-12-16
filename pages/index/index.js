// pages/index/index.js
const {
  CATEGORIES,
  formatMoney,
  calculateAssetStats,
  normalizeAssetFlags,
  getCategoryInfo
} = require('../../utils/util');

const SORT_OPTIONS = [
  { key: 'date_desc', label: '最新购买' },
  { key: 'daily_desc', label: '日均最高' },
  { key: 'price_desc', label: '金额最高' },
  { key: 'days_desc', label: '使用最久' }
];

Page({
  data: {
    categories: [{ id: 'all', name: '全部', icon: '📋' }, ...CATEGORIES],
    activeCategory: 'all',
    sortOptions: SORT_OPTIONS,
    sortIndex: 0,
    rawAssets: [],
    displayAssets: [],
    summary: {
      totalAmount: '0.00',
      totalDailyCost: '0.00',
      count: 0
    }
  },

  onShow() {
    this.loadAssets();
  },

  onPullDownRefresh() {
    this.loadAssets();
    wx.stopPullDownRefresh();
  },

  loadAssets() {
    const stored = wx.getStorageSync('assets');
    const rawAssets = Array.isArray(stored) ? stored : [];
    const now = new Date();

    const enriched = rawAssets.map((item) => {
      const stats = calculateAssetStats(item, now);
      const flags = normalizeAssetFlags(item);
      const catInfo = getCategoryInfo(item.category);
      return {
        ...item,
        ...stats,
        ...flags,
        iconType: item.iconType || 'emoji',
        icon: item.icon || catInfo.icon,
        hasIncome: (Number(item.income) || 0) > 0,
        categoryName: catInfo.name,
        categoryIcon: catInfo.icon,
        categoryColor: catInfo.color
      };
    });

    this.setData({ rawAssets: enriched }, () => {
      this.applyFilterAndSort();
    });
  },

  applyFilterAndSort() {
    const { rawAssets, activeCategory, sortOptions, sortIndex } = this.data;

    const filtered =
      activeCategory === 'all'
        ? [...rawAssets]
        : rawAssets.filter((item) => item.category === activeCategory);

    const sortKey = sortOptions[sortIndex].key;
    filtered.sort((a, b) => {
      if (sortKey === 'daily_desc') return b.dailyCost - a.dailyCost;
      if (sortKey === 'price_desc') return (b.totalPrice || 0) - (a.totalPrice || 0);
      if (sortKey === 'days_desc') return b.daysUsed - a.daysUsed;
      // 默认按购买日期倒序
      return (b.purchaseDate || '').localeCompare(a.purchaseDate || '');
    });

    let totalAmount = 0;
    let totalDailyCost = 0;
    filtered.forEach((item) => {
      if (item.includeInTotal) {
        totalAmount += item.totalPrice || 0;
      }
      if (item.includeInDaily) {
        totalDailyCost += item.dailyCost || 0;
      }
    });

    this.setData({
      displayAssets: filtered,
      summary: {
        totalAmount: formatMoney(totalAmount),
        totalDailyCost: formatMoney(totalDailyCost),
        count: filtered.length
      }
    });
  },

  onSelectCategory(e) {
    const { id } = e.currentTarget.dataset;
    this.setData({ activeCategory: id }, () => {
      this.applyFilterAndSort();
    });
  },

  onSortChange(e) {
    const sortIndex = Number(e.detail.value);
    this.setData({ sortIndex }, () => {
      this.applyFilterAndSort();
    });
  },

  onAddAsset() {
    wx.navigateTo({
      url: '/pages/add/add'
    });
  },

  onEditAsset(e) {
    const { id } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/add/add?id=${encodeURIComponent(id)}`
    });
  }
});
