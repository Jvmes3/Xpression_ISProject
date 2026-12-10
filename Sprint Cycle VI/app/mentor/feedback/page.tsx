import { redirect } from "next/navigation";

export default function MentorFeedbackPage() {
  redirect("/mentor/history?tab=feedbacks");
}
