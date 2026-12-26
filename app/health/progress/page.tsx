import { redirect } from "next/navigation"

export default function HealthProgressRedirect() {
  redirect("/health/log?tab=charts")
}
