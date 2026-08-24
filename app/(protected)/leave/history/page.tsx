import { redirect } from "next/navigation";

export default async function LeaveHistoryPage() {
  redirect("/leave/requests");
}
