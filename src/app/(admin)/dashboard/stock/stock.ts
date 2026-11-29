export interface StockItem {
  id: string
  name: string
  category: string | null
  quantity: number | null
  unit: string | null
  value: number | null
  alert_threshold: number | null
  is_active: boolean
}
