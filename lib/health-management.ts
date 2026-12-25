export const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000

/** Returns YYYY-MM-DD in Asia/Bangkok timezone. */
export function getBkkDateKey(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(date)
}

/** Shifts a YYYY-MM-DD dateKey by deltaDays. */
export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split("-").map(Number)
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays))
  return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, "0")}-${String(utc.getUTCDate()).padStart(2, "0")}`
}

/** Converts a YYYY-MM-DD Bangkok calendar date to UTC start/end instants. */
export function getBkkBoundsForKey(dateKey: string): { start: Date; end: Date } {
  const [y, m, d] = dateKey.split("-").map(Number)
  const start = new Date(Date.UTC(y, m - 1, d) - BANGKOK_OFFSET_MS)
  const end = new Date(Date.UTC(y, m - 1, d + 1) - BANGKOK_OFFSET_MS - 1)
  return { start, end }
}

/** Calendar day difference (keyA - keyB). */
export function diffDateKeys(keyA: string, keyB: string): number {
  const [ya, ma, da] = keyA.split("-").map(Number)
  const [yb, mb, db] = keyB.split("-").map(Number)
  const a = Math.floor(Date.UTC(ya, ma - 1, da) / 86_400_000)
  const b = Math.floor(Date.UTC(yb, mb - 1, db) / 86_400_000)
  return a - b
}

/** Calculates minutes between HH:mm (mealTime) and HH:mm (bedTime), wrapping past midnight safely. */
export function calcMealToBedMinutes(lastMealTime?: string | null, bedTime?: string | null): number | null {
  if (!lastMealTime || !bedTime) return null
  const [mh, mm] = lastMealTime.split(":").map(Number)
  const [bh, bm] = bedTime.split(":").map(Number)
  if ([mh, mm, bh, bm].some((n) => Number.isNaN(n))) return null
  const mealMin = mh * 60 + mm
  let bedMin = bh * 60 + bm
  if (bedMin < mealMin) bedMin += 24 * 60
  return bedMin - mealMin
}

/** Calculates sleep duration in minutes from two ISO datetime strings or Date objects. */
export function calcSleepDurationMinutes(start?: Date | string | null, end?: Date | string | null): number | null {
  if (!start || !end) return null
  const s = new Date(start).getTime()
  const e = new Date(end).getTime()
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null
  return Math.round((e - s) / 60_000)
}

export const DEFAULT_DAILY_ROUTINE = [
  { time: "05:15", label: "ตื่นนอน" },
  { time: "06:30", label: "ถึงที่ทำงาน" },
  { time: "06:30–07:45", label: "พักผ่อนในรถ" },
  { time: "08:30", label: "เริ่มงาน" },
  { time: "18:30", label: "เลิกงาน" },
  { time: "20:00", label: "ถึงบ้าน" },
  { time: "22:00", label: "เป้าหมายเวลาเข้านอน" },
  { time: "24:00", label: "เวลานอนปัจจุบัน" },
]

export const DEFAULT_CHECKLIST_TEMPLATES = [
  { title: "ดื่มน้ำหลังตื่นนอน", scheduledTime: "05:20", sortOrder: 1 },
  { title: "รับประทานอาหารเช้า", scheduledTime: "07:50", sortOrder: 2 },
  { title: "ฝึกขับถ่ายหลังอาหาร", scheduledTime: "08:15", sortOrder: 3 },
  { title: "กินยาตามแผนการรักษา", scheduledTime: "08:20", sortOrder: 4 },
  { title: "ดื่มน้ำตามเป้าหมาย", scheduledTime: "12:00", sortOrder: 5 },
  { title: "ลุกเปลี่ยนอิริยาบถทุก 30–60 นาที", scheduledTime: "10:00", sortOrder: 6 },
  { title: "เดินหลังอาหารกลางวัน", scheduledTime: "12:45", sortOrder: 7 },
  { title: "บริหารหลังและสะโพกเบา ๆ", scheduledTime: "20:15", sortOrder: 8 },
  { title: "เว้นอาหารก่อนนอนอย่างน้อย 3 ชั่วโมง", scheduledTime: "19:00", sortOrder: 9 },
  { title: "บันทึกอาการสุขภาพ", scheduledTime: "21:30", sortOrder: 10 },
  { title: "เข้านอนตามเป้าหมาย", scheduledTime: "22:00", sortOrder: 11 },
]

export const DEFAULT_SYMPTOM_TEMPLATES = [
  {
    categoryKey: "BOWEL_HEMORRHOID",
    name: "ขับถ่าย & ริดสีดวง",
    description: "บันทึกการขับถ่าย Bristol Stool Scale 1–7 อาการเลือดออก และก้อนยื่น",
    sortOrder: 1,
    fieldsJson: [
      { key: "hadBowelMovement", label: "ขับถ่ายวันนี้", type: "boolean" },
      { key: "bristolType", label: "Bristol Stool Scale (1–7)", type: "number" },
      { key: "stoolSize", label: "ขนาดอุจจาระ", type: "select", options: ["เล็ก", "ปกติ", "ใหญ่"] },
      { key: "hardness", label: "ความแข็ง", type: "select", options: ["เหลว", "นิ่มปกติ", "แข็ง"] },
      { key: "straining", label: "ระดับการเบ่ง", type: "select", options: ["ไม่เบ่ง", "เล็กน้อย", "มาก"] },
      { key: "bleeding", label: "ปริมาณเลือดออก", type: "select", options: ["ไม่มี", "ติดกระดาษ", "หยดเล็กน้อย", "ออกมาก"] },
      { key: "prolapse", label: "ก้อนยื่น", type: "select", options: ["ไม่มี", "หดกลับเอง", "ต้องดันกลับ", "ดันกลับไม่ได้"] },
    ],
  },
  {
    categoryKey: "GERD_THROAT",
    name: "กรดไหลย้อน & อาการทางคอ",
    description: "บันทึกอาการติดคอ แสบร้อนกลางอก เรอเปรี้ยว และระยะห่างอาหารก่อนนอน",
    sortOrder: 2,
    fieldsJson: [
      { key: "globus", label: "รู้สึกเหมือนมีอะไรติดคอ", type: "boolean" },
      { key: "heartburn", label: "แสบร้อนกลางอก", type: "boolean" },
      { key: "acidReflux", label: "เรอเปรี้ยว", type: "boolean" },
      { key: "throatClearing", label: "กระแอม", type: "boolean" },
      { key: "phlegm", label: "เสมหะ", type: "boolean" },
      { key: "bloating", label: "แน่นท้อง", type: "boolean" },
      { key: "dysphagia", label: "กลืนลำบากหรือกลืนเจ็บ", type: "boolean" },
      { key: "lastMealTime", label: "เวลาอาหารมื้อสุดท้าย", type: "time" },
      { key: "bedTime", label: "เวลาเข้านอน", type: "time" },
      { key: "triggerFood", label: "อาหารที่สงสัยว่ากระตุ้นอาการ", type: "text" },
    ],
  },
  {
    categoryKey: "BACK_HIP",
    name: "ปวดหลัง & สะโพก",
    description: "บันทึกตำแหน่งปวด ระยะเวลานั่งต่อเนื่อง และอาการเตือนทางระบบประสาท",
    sortOrder: 3,
    fieldsJson: [
      { key: "location", label: "ตำแหน่งปวด", type: "select", options: ["หลังล่าง", "สะโพกซ้าย", "สะโพกขวา", "หลังล่าง+สะโพก"] },
      { key: "radiatingPain", label: "ปวดร้าวลงขา", type: "boolean" },
      { key: "numbness", label: "อาการชา", type: "boolean" },
      { key: "weakness", label: "อาการอ่อนแรง", type: "boolean" },
      { key: "saddleNumbnessOrIncontinence", label: "ชาหว่างขา / กลั้นปัสสาวะอุจจาระไม่ได้", type: "boolean" },
      { key: "sittingMinutes", label: "ระยะเวลานั่งต่อเนื่อง (นาที)", type: "number" },
      { key: "triggerActivity", label: "กิจกรรมที่อาจกระตุ้นอาการ", type: "text" },
      { key: "exerciseDone", label: "การบริหารร่างกาย", type: "text" },
      { key: "exerciseResult", label: "ผลหลังบริหาร", type: "select", options: ["ดีขึ้น", "เท่าเดิม", "แย่ลง"] },
    ],
  },
]

export const DEFAULT_ALERT_RULES = [
  { ruleKey: "WATER_LOW", label: "ดื่มน้ำไม่ถึงเป้าหมาย", isEnabled: true, thresholdValue: 2000, windowDays: 1 },
  { ruleKey: "CONSTIPATION_DAYS", label: "ไม่ได้ขับถ่ายติดต่อกัน", isEnabled: true, thresholdValue: 3, windowDays: 3 },
  { ruleKey: "LAXATIVE_NO_EFFECT", label: "ยังไม่ถ่ายหลังเริ่มยาระบาย 2–3 วัน", isEnabled: true, thresholdValue: 3, windowDays: 3 },
  { ruleKey: "BLEEDING_REPEAT", label: "มีเลือดออกทางทวารซ้ำ", isEnabled: true, thresholdValue: 2, windowDays: 7 },
  { ruleKey: "MEAL_BEFORE_BED", label: "เว้นอาหารก่อนนอนน้อยกว่า 3 ชั่วโมง", isEnabled: true, thresholdValue: 180, windowDays: 1 },
  { ruleKey: "SLEEP_LOW", label: "นอนน้อยกว่า 7 ชั่วโมง", isEnabled: true, thresholdValue: 420, windowDays: 1 },
  { ruleKey: "SITTING_LONG", label: "นั่งต่อเนื่องเกินเวลาที่กำหนด", isEnabled: true, thresholdValue: 60, windowDays: 1 },
  { ruleKey: "APPOINTMENT_SOON", label: "ใกล้ถึงวันนัดแพทย์", isEnabled: true, thresholdValue: 7, windowDays: 7 },
]

export const DEFAULT_MEDICATIONS_TEMPLATE = [
  {
    name: "Daflon",
    dosage: 1000,
    unit: "mg",
    scheduleType: "SCHEDULED",
    timesJson: ["08:20", "19:30"],
    instructions: "ครั้งละ 1 เม็ด วันละ 2 ครั้ง เช้าและเย็น",
    precautionNote: "รับประทานตามแผนแพทย์สั่ง ไม่ปรับขนาดยาเอง",
  },
  {
    name: "Mucilin SF",
    dosage: 1,
    unit: "ซอง",
    scheduleType: "PRN",
    timesJson: ["18:30"],
    instructions: "ครั้งละ 1 ซอง วันละครั้งช่วงเย็น หรือเมื่อมีอาการ",
    precautionNote: "เว้นห่างจากยาอื่นอย่างน้อย 2 ชั่วโมง และดื่มน้ำตามมาก ๆ หรือตามคำแนะนำเภสัชกร",
  },
  {
    name: "Duphalac",
    dosage: 30,
    unit: "ml",
    scheduleType: "SCHEDULED",
    timesJson: ["21:45"],
    instructions: "ครั้งละ 30 ml วันละครั้งก่อนนอน",
    precautionNote: "หากไม่ขับถ่ายหลังเริ่มใช้ 2–3 วัน ให้ติดต่อแพทย์หรือเภสัชกร",
  },
]

export const DEFAULT_CONDITIONS_TEMPLATE = [
  { name: "ริดสีดวงทวาร", onsetNote: "2–3 ปี (ยังไม่ยืนยันระยะ)", status: "MONITORING", isConfirmed: false, notes: "มีก้อนยื่น ต้องใช้นิ้วดันกลับ มีเลือดแดงสดหยดเป็นบางครั้ง" },
  { name: "ท้องผูก", onsetNote: "ขับถ่ายทุก 3–4 วัน", status: "MONITORING", isConfirmed: false, notes: "อุจจาระก้อนใหญ่ บางครั้งแข็ง" },
  { name: "อาการสงสัยกรดไหลย้อนขึ้นคอ", onsetNote: "ประมาณ 2 เดือน", status: "MONITORING", isConfirmed: false, notes: "รู้สึกเหมือนสิ่งของติดคอ กลืนอาหารได้ตามปกติ" },
  { name: "ปวดหลังและสะโพก", onsetNote: "เป็นบางครั้ง", status: "MONITORING", isConfirmed: false, notes: "ยังไม่ยืนยันสาเหตุ" },
]

export const MEDICAL_DISCLAIMER =
  "ข้อมูลทั้งหมดใช้เพื่อการบันทึกและติดตามสุขภาพส่วนตัวเท่านั้น ไม่ใช่การวินิจฉัยโรค ไม่ปรับขนาดยา และไม่ทดแทนคำแนะนำจากแพทย์หรือเภสัชกร"

export const BRISTOL_DESCRIPTIONS: Record<number, string> = {
  1: "Type 1: ก้อนแข็งแยกคล้ายลูกกระสุน (ท้องผูกมาก)",
  2: "Type 2: เป็นลำตะปุ่มตะป่ำแข็ง (ท้องผูก)",
  3: "Type 3: เป็นลำมีรอยแตก (ปกติค่อนข้างแห้ง)",
  4: "Type 4: เป็นลำเรียบนิ่ม (ปกติที่สุด)",
  5: "Type 5: ก้อนนิ่มขอบชัด (ขาดกากใยเล็กน้อย)",
  6: "Type 6: เละเป็นชิ้นๆ (เริ่มถ่ายเหลว)",
  7: "Type 7: เป็นน้ำทั้งหมด (ท้องเสีย)",
}
