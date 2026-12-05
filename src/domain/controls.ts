import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {"key": "oldHydration", "label": "旧种含水率", "type": "number", "unit": "%", "min": 0, "max": 300, "step": 0.1},
  {"key": "newHydration", "label": "目标含水率", "type": "number", "unit": "%", "min": 0, "max": 300, "step": 0.1},
  {"key": "inoculation", "label": "留种面粉占总粉", "type": "number", "unit": "%", "min": 0, "max": 100, "step": 0.1},
  {"key": "mature", "label": "现有熟种湿重", "type": "number", "unit": "g", "min": 0, "max": 20000, "step": 0.1},
  {"key": "reserve", "label": "下班备用湿重", "type": "number", "unit": "g", "min": 0, "max": 10000, "step": 0.1},
  {"key": "scope", "label": "计入范围", "type": "select", "options": ["只计已排程", "含机动加炉"]},
]

export const scenarios: Scenario[] = [
  {"name": "常规续养", "description": "纳入已排炉次，保留 35 g 下班备用。", "values": {"oldHydration": 100, "newHydration": 100, "inoculation": 15, "mature": 155, "reserve": 35, "scope": "只计已排程"}},
  {"name": "熟种短缺", "description": "保留原配方，将当日可用熟种改为实称 55 g。", "values": {"oldHydration": 100, "newHydration": 100, "inoculation": 15, "mature": 55, "reserve": 35, "scope": "只计已排程"}},
  {"name": "含机动试炉", "description": "把两笔机动炉次算入，并按偏硬的续养目标调整水量。", "values": {"oldHydration": 110, "newHydration": 82, "inoculation": 18, "mature": 240, "reserve": 50, "scope": "含机动加炉"}},
]
