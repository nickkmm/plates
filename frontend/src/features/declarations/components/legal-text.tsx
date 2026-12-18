import legalText from "@/features/declarations/legal-text.json";

const LIST_STYLES: Readonly<Record<string, string>> = {
  ordered: "list-[lower-alpha]",
  bulleted: "list-disc",
};

// Sections 4 to 6 of the declaration, word for word, with the numbers the
// printed PDF gives them. tests/core/test_declaration_pdf.py keeps the JSON
// equal to app/declarations/pdf.py: change both at once.
export function LegalText() {
  return (
    <div className="flex flex-col gap-6 text-sm leading-relaxed">
      {legalText.map((section) => (
        <section key={section.title} className="flex flex-col gap-3">
          <h3 className="text-base leading-tight">{section.title}</h3>
          {section.blocks.map((block, position) => {
            if (!block.items) return <p key={position}>{block.text}</p>;
            const List = block.type === "ordered" ? "ol" : "ul";
            return (
              <List key={position} className={`flex flex-col gap-2 pl-5 ${LIST_STYLES[block.type]}`}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </List>
            );
          })}
        </section>
      ))}
    </div>
  );
}
