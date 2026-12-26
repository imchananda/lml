export type WorkoutGuide = {
  image: string
  youtubeUrl: string
  tip: string
}

const yt = (q: string) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${q} proper form tutorial`)}`

export const WORKOUT_GUIDES: Record<string, WorkoutGuide> = {
  // Program A — Full Body
  "Chair Squat": {
    image: "/workouts/chair-squat.jpg",
    youtubeUrl: yt("Chair Squat"),
    tip: "เข่าไม่เลยปลายเท้าจนเจ็บ หลังตรง ลงช้า ๆ แตะเก้าอี้เบา ๆ แล้วดันขึ้นด้วยส้นเท้า",
  },
  "Wall Push-up": {
    image: "/workouts/wall-push-up.jpg",
    youtubeUrl: yt("Wall Push-up"),
    tip: "ลำตัวเป็นเส้นตรง ไม่แอ่นหลังล่าง งอศอกเฉียงลงเล็กน้อยประมาณ 45°",
  },
  "Standing Side Leg Raise": {
    image: "/workouts/standing-side-leg-raise.jpg",
    youtubeUrl: yt("Standing Side Leg Raise"),
    tip: "ปลายเท้าชี้ตรงไปข้างหน้า ลำตัวตั้งตรง ไม่เอียงหนีขณะยกขา",
  },
  "Calf Raise": {
    image: "/workouts/calf-raise.jpg",
    youtubeUrl: yt("Standing Calf Raise"),
    tip: "จับเก้าอี้ช่วยทรงตัว เขย่งขึ้นช้า ๆ ค้าง 1 วินาที แล้วค่อย ๆ ลดส้นเท้าลง",
  },
  "Standing Hip Extension": {
    image: "/workouts/standing-hip-extension.jpg",
    youtubeUrl: yt("Standing Hip Extension"),
    tip: "เกร็งก้นเล็กน้อยตอนเหยียดขาไปด้านหลัง ห้ามแอ่นหลังล่าง",
  },
  "Shoulder Blade Squeeze": {
    image: "/workouts/shoulder-blade-squeeze.jpg",
    youtubeUrl: yt("Shoulder Blade Squeeze"),
    tip: "ลดไหล่ลงไม่ยักไหล่ บีบสะบักเข้าหากันค้าง 2 วินาทีแล้วคลายช้า ๆ",
  },

  // Program B — Low Impact Cardio
  "March in Place": {
    image: "/workouts/march-in-place.jpg",
    youtubeUrl: yt("March in Place low impact cardio"),
    tip: "ลงน้ำหนักเต็มเท้าเบา ๆ แกว่งแขนสัมพันธ์กับขา หายใจสม่ำเสมอ",
  },
  "Side Step": {
    image: "/workouts/side-step.jpg",
    youtubeUrl: yt("Side Step low impact cardio"),
    tip: "ก้าวซ้าย-ขวาตามจังหวะที่สบาย งอเข่าเล็กน้อยเพื่อลดแรงกระแทก",
  },
  "Heel Tap": {
    image: "/workouts/heel-tap.jpg",
    youtubeUrl: yt("Heel Tap exercise low impact"),
    tip: "แตะส้นเท้าด้านหน้าสลับซ้าย-ขวา รักษาหลังตรงและแกว่งแขนเบา ๆ",
  },
  "Low Knee Lift": {
    image: "/workouts/low-knee-lift.jpg",
    youtubeUrl: yt("Low Knee Lift cardio"),
    tip: "ยกเข่าระดับที่สบาย เกร็งหน้าท้องเบา ๆ ไม่ก้มตัวลงไปหาเข่า",
  },
  "Standing Punch": {
    image: "/workouts/standing-punch.jpg",
    youtubeUrl: yt("Standing Air Punch low impact cardio"),
    tip: "หมุนไหล่และสะโพกเล็กน้อย ไม่ล็อกข้อศอกสุดตอนเหยียดแขน",
  },

  // Program C — Stretch & Recovery
  "Seated Figure 4 Stretch": {
    image: "",
    youtubeUrl: yt("Seated Figure 4 Stretch"),
    tip: "นั่งหลังตรง วางข้อเท้าเหนือเข่าอีกข้าง โน้มตัวไปข้างหน้าเบา ๆ แค่ตึงพอดี",
  },
  "Standing Hip Flexor Stretch": {
    image: "/workouts/standing-hip-flexor-stretch.jpg",
    youtubeUrl: yt("Standing Hip Flexor Stretch"),
    tip: "ก้าวขาหลังตรง ดันสะโพกไปข้างหน้าเล็กน้อย ไม่แอ่นหลังล่าง",
  },
  "Hamstring Stretch": {
    image: "/workouts/hamstring-stretch.jpg",
    youtubeUrl: yt("Standing Hamstring Stretch"),
    tip: "วางส้นเท้าด้านหน้า กระดกปลายเท้าขึ้น ก้มจากสะโพกโดยรักษาหลังตรง",
  },
  "Calf Stretch": {
    image: "/workouts/calf-stretch.jpg",
    youtubeUrl: yt("Wall Calf Stretch"),
    tip: "ดันผนังเบา ๆ ให้ส้นเท้าหลังติดพื้นตลอดเวลา ยืดค้างข้างละ 20–30 วินาที",
  },
  "Gentle Walking": {
    image: "/workouts/gentle-walking.jpg",
    youtubeUrl: yt("Easy indoor walking cool down"),
    tip: "เดินสบาย ๆ ผ่อนคลาย หายใจเข้าออกลึก ๆ ช้า ๆ",
  },
  "Glute Bridge": {
    image: "",
    youtubeUrl: yt("Glute Bridge lower back safe"),
    tip: "ดันส้นเท้าขึ้นและเกร็งก้น ยกแค่ลำตัวเป็นเส้นตรง อย่าแอ่นหลังล่างเกินไป",
  },
  "Bird-Dog": {
    image: "",
    youtubeUrl: yt("Bird Dog exercise lower back"),
    tip: "เกร็งหน้าท้องเบา ๆ เหยียดแขนขาตรงข้ามโดยไม่บิดสะโพกหรือแอ่นหลัง",
  },
  "Cat-Cow Stretch": {
    image: "",
    youtubeUrl: yt("Cat Cow Stretch lower back"),
    tip: "เคลื่อนไหวช้า ๆ นุ่มนวลตามลมหายใจ หยุดหากรู้สึกเจ็บแปลบที่หลัง",
  },
  "Cat-Cow": {
    image: "",
    youtubeUrl: yt("Cat Cow Stretch lower back"),
    tip: "เคลื่อนไหวช้า ๆ นุ่มนวลตามลมหายใจ หยุดหากรู้สึกเจ็บแปลบที่หลัง",
  },
  "Diaphragmatic Breathing": {
    image: "",
    youtubeUrl: yt("Diaphragmatic Breathing lower back pain"),
    tip: "วางมือบนหน้าท้อง หายใจเข้าช้า ๆ ให้ท้องพอง ออกยาว ๆ ให้ซี่โครงและหลังล่างผ่อนคลาย",
  },
  "Pelvic Tilt": {
    image: "",
    youtubeUrl: yt("Supine Pelvic Tilt exercise"),
    tip: "นอนหงายชันเข่า แขม่วท้องเบา ๆ กดหลังล่างแนบพื้นโดยไม่กลั้นหายใจ",
  },
  "Heel Slide": {
    image: "",
    youtubeUrl: yt("Heel Slide core stability exercise"),
    tip: "เลื่อนส้นเท้าเหยียดออกช้า ๆ เท่าที่หลังล่างยังแนบพื้นได้นิ่ง ไม่แอ่นหลัง",
  },
  "Modified Bird Dog": {
    image: "",
    youtubeUrl: yt("Modified Bird Dog exercise lower back"),
    tip: "เริ่มจากเหยียดทีละขาหรือทีละแขนก่อน รักษาสะโพกขนานพื้นไม่เอียง",
  },
  "Clamshell": {
    image: "",
    youtubeUrl: yt("Clamshell exercise gluteus medius"),
    tip: "นอนตะแคงให้หลังและสะโพกนิ่ง อย่าหงายตัวตามตอนยกเข่าบน",
  },
  "Hip Flexor Stretch": {
    image: "/workouts/standing-hip-flexor-stretch.jpg",
    youtubeUrl: yt("Standing Hip Flexor Stretch"),
    tip: "ก้าวขาหลังตรง ดันสะโพกไปข้างหน้าเล็กน้อย ไม่แอ่นหลังล่าง",
  },
  "Gentle Lower Trunk Rotation": {
    image: "",
    youtubeUrl: yt("Gentle Lower Trunk Rotation stretch"),
    tip: "วางไหล่ติดพื้นตลอดเวลา เอียงเข่าช้า ๆ เท่าที่รู้สึกสบายไม่เจ็บแปลบ",
  },
  "Standing Side Stretch": {
    image: "",
    youtubeUrl: yt("Standing Side Stretch"),
    tip: "ยืนมั่นคง เอนลำตัวไปด้านข้างช้า ๆ หายใจเข้าออกลึก ๆ ไม่โน้มตัวไปข้างหน้า",
  },
}

export function getWorkoutGuide(name: string): WorkoutGuide {
  const exact = WORKOUT_GUIDES[name]
  if (exact) return exact
  const stripped = name.replace(/^[A-Z]\d{2}\s+/i, "").trim()
  if (WORKOUT_GUIDES[stripped]) return WORKOUT_GUIDES[stripped]
  return {
    image: "",
    youtubeUrl: yt(stripped || name),
    tip: "เคลื่อนไหวช้า ๆ ควบคุมจังหวะ และหยุดพักทันทีหากมีอาการปวดผิดปกติ",
  }
}
