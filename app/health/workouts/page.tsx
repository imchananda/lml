import { redirect } from "next/navigation"

export default function HealthWorkoutsRedirect() {
  redirect("/health/calories?tab=workouts")
}
