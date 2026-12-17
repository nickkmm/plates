import type { DeclarationFormOptions } from "@/features/declarations/schemas";

const LINK = "font-medium text-foreground underline underline-offset-4 wrap-anywhere";

// The personal-data authorization exactly as the API returns it. Parts 1 and
// 3 of the second paragraph are the e-mail and the address of the policy.
export function DataPolicyText({ policy }: { policy: DeclarationFormOptions["data_policy"] }) {
  const [beforeEmail, email, beforeUrl, url, ...rest] = policy.paragraph_2_parts;

  return (
    <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">
      <h3 className="text-base leading-tight text-foreground">{policy.title}</h3>
      <p>{policy.paragraph_1}</p>
      <p>
        {beforeEmail}
        <a href={`mailto:${email}`} className={LINK}>
          {email}
        </a>
        {beforeUrl}
        <a href={url} target="_blank" rel="noopener" className={LINK}>
          {url}
        </a>
        {rest}
      </p>
    </div>
  );
}
