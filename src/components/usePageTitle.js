import { useEffect } from "react";

export default function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | Lucky Verma` : "Lucky Verma | Full Stack & AI/ML Developer";
  }, [title]);
}
