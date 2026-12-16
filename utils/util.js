// utils/util.js

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const CATEGORIES = [
  { id: 'digital', name: '数码电子', icon: '💻', color: '#1677ff' },
  { id: 'appliance', name: '家用电器', icon: '🏠', color: '#52c41a' },
  { id: 'vehicle', name: '交通出行', icon: '🚗', color: '#fa8c16' },
  { id: 'life', name: '生活好物', icon: '🛋️', color: '#722ed1' },
  { id: 'sport', name: '运动户外', icon: '🚴', color: '#13c2c2' },
  { id: 'other', name: '其他资产', icon: '📦', color: '#8c8c8c' }
];

const DEFAULT_ICONS = [
  '💻', '📱', '⌚', '🎧', '📷', '🎮',
  '🖥️', '🚗', '🚲', '🏠', '🛋️', '🎒',
  '👟', '🎸', '☕', '📦'
];

const INCOME_TYPES = [
  { id: 'rent', name: '出租收益' },
  { id: 'cashback', name: '返现补贴' },
  { id: 'resale', name: '二手回血' },
  { id: 'dividend', name: '分红利息' },
  { id: 'other', name: '其他收益' }
];

/**
 * 将 Date 对象格式化为 YYYY-MM-DD
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 将 YYYY-MM-DD 字符串安全解析为本地零点 Date 对象（避免时区偏差）
 * @param {string} dateStr
 * @returns {Date|null}
 */
function parseLocalDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [year, month, day] = parts;
  return new Date(year, month - 1, day);
}

/**
 * 格式化金额为保留两位小数的字符串
 * @param {number} amount
 * @returns {string}
 */
function formatMoney(amount) {
  const num = Number(amount);
  if (isNaN(num)) return '0.00';
  return num.toFixed(2);
}

/**
 * 计算单个资产的使用天数、净花费与日均花费（含可合并的附加资产）
 * 规则：购买当天计为第 1 天（daysUsed = diffDays + 1），避免除零
 * 合并总价 = 主资产购买金额 + 附加资产金额之和
 * 净花费 = 合并总价 - 资产收益
 * @param {Object} asset - 资产对象 { price, income, purchaseDate, attachments }
 * @param {Date} [referenceDate] - 参考日期（默认为今天）
 * @returns {Object}
 */
function calculateAssetStats(asset, referenceDate = new Date()) {
  const basePrice = Math.max(0, Number(asset.price) || 0);
  const attachments = Array.isArray(asset.attachments) ? asset.attachments : [];
  const attachmentsTotal = attachments.reduce(
    (sum, item) =>
      item.includeInTotal === false ? sum : sum + Math.max(0, Number(item.price) || 0),
    0
  );
  const totalPrice = basePrice + attachmentsTotal;
  const incomes = Array.isArray(asset.incomes) ? asset.incomes : null;
  const income = incomes
    ? incomes.reduce((sum, item) => sum + Math.max(0, Number(item.amount) || 0), 0)
    : Math.max(0, Number(asset.income) || 0);
  const netCost = totalPrice - income;
  const purchase = parseLocalDate(asset.purchaseDate);
  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  if (!purchase) {
    return {
      daysUsed: 1,
      basePrice,
      attachmentsTotal,
      attachmentsCount: attachments.length,
      totalPrice,
      netCost,
      netCostText: formatMoney(netCost),
      incomeText: formatMoney(income),
      dailyCost: netCost,
      dailyCostText: formatMoney(netCost),
      priceText: formatMoney(totalPrice),
      isFuture: false
    };
  }

  const diffDays = Math.floor((today.getTime() - purchase.getTime()) / MS_PER_DAY);
  const isFuture = diffDays < 0;
  const daysUsed = isFuture ? 1 : diffDays + 1;
  const dailyCost = netCost / daysUsed;

  return {
    daysUsed,
    basePrice,
    attachmentsTotal,
    attachmentsCount: attachments.length,
    totalPrice,
    netCost,
    netCostText: formatMoney(netCost),
    incomeText: formatMoney(income),
    dailyCost,
    dailyCostText: formatMoney(dailyCost),
    priceText: formatMoney(totalPrice),
    isFuture
  };
}

/**
 * 规范化资产开关默认值（兼容旧数据）
 * @param {Object} asset
 * @returns {Object}
 */
function normalizeAssetFlags(asset = {}) {
  return {
    includeInTotal: asset.includeInTotal !== false,
    includeInDaily: asset.includeInDaily !== false,
    isRetired: Boolean(asset.isRetired),
    isSold: Boolean(asset.isSold)
  };
}

/**
 * 根据分类 ID 获取分类元数据
 * @param {string} categoryId
 * @returns {Object}
 */
function getCategoryInfo(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId) || CATEGORIES[CATEGORIES.length - 1];
}

module.exports = {
  CATEGORIES,
  DEFAULT_ICONS,
  INCOME_TYPES,
  formatDate,
  parseLocalDate,
  formatMoney,
  calculateAssetStats,
  normalizeAssetFlags,
  getCategoryInfo
};
