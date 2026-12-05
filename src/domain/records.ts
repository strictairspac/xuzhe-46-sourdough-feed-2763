import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {"key": "portions", "label": "每炉用种", "type": "number", "unit": "g", "min": 0, "max": 3000, "step": 1},
  {"key": "batches", "label": "炉次数", "type": "number", "unit": "炉", "min": 1, "max": 50, "step": 1},
  {"key": "status", "label": "出炉状态", "type": "select", "options": ["已排程", "机动加炉"]},
]

export const seedRecords: Item[] = [
  {"id": "BK01", "name": "07:00 原味圆包", "group": "清晨", "values": {"portions": 180, "batches": 1, "status": "已排程"}, "note": "常规明炉圆包，以每炉熟种湿重登记。"},
  {"id": "BK02", "name": "08:00 核桃乡村包", "group": "清晨", "values": {"portions": 115, "batches": 2, "status": "已排程"}, "note": "两炉共用同一配料称量口径。"},
  {"id": "BK03", "name": "08:50 葡萄干裸麦", "group": "上午", "values": {"portions": 140, "batches": 1, "status": "已排程"}, "note": "配方配料另外称取。"},
  {"id": "BK04", "name": "09:45 小餐包", "group": "上午", "values": {"portions": 60, "batches": 1, "status": "已排程"}, "note": "最后一炉小单，仍需保留。"},
  {"id": "BK05", "name": "11:30 法棍小试", "group": "试炉", "values": {"portions": 80, "batches": 1, "status": "机动加炉"}, "note": "如门店样品确认，加入明日用量。"},
  {"id": "BK06", "name": "13:15 圆包加炉", "group": "试炉", "values": {"portions": 130, "batches": 1, "status": "机动加炉"}, "note": "预约样品，按复核场景才计入。"},
]
