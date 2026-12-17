import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/** Markdown-Darstellung für Chat-Antworten, Zusammenfassungen und Kartentexte. HTML im Text wird nicht ausgeführt. */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("prose-pie", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children: linkChildren, href }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {linkChildren}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
