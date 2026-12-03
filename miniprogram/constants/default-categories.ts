// constants/default-categories.ts
// 新用户首次启动时写入的默认分类。
// 名称取自既有档案备份，按分类页展示顺序排列；ID 固定，避免首次并发建库时各页面拿到不同 ID。

export interface DefaultCategory {
  id: string
  name: string
}

export const DEFAULT_CATEGORIES: ReadonlyArray<DefaultCategory> = [
  { id: 'cat_default_bedroom', name: '卧室' },
  { id: 'cat_default_kitchen', name: '厨房' },
  { id: 'cat_default_outdoor', name: '户外' },
  { id: 'cat_default_digital', name: '数码' },
  { id: 'cat_default_peripheral', name: '外设' },
  { id: 'cat_default_gaming', name: '游戏' },
  { id: 'cat_default_appliance', name: '家电' },
  { id: 'cat_default_storage', name: '收纳' },
  { id: 'cat_default_daily', name: '日用' },
  { id: 'cat_default_hardware', name: '五金工具' },
  { id: 'cat_default_apparel', name: '服饰' },
  { id: 'cat_default_food', name: '食品' },
  { id: 'cat_default_toy', name: '玩具' },
  { id: 'cat_default_handcraft', name: '手工' },
  { id: 'cat_default_fitness', name: '健身' },
  { id: 'cat_default_collection', name: '收藏' },
  { id: 'cat_default_study', name: '学习' },
  { id: 'cat_default_other', name: '其他' },
]
