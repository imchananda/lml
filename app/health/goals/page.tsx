import { redirect } from "next/navigation"

export default function HealthGoalsRedirect() {
  redirect("/health/log?tab=goals")
}
