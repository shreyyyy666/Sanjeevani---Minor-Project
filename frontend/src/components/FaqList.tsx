import { Plus } from "@phosphor-icons/react/dist/ssr";

import type { Faq } from "@/lib/faq";

/** Native disclosure widgets: keyboard and screen reader support for free. */
export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="grid">
      {faqs.map((faq) => (
        <details key={faq.id} id={faq.id} className="group border-b border-rule py-6 first:border-t">
          <summary className="heading-6 flex cursor-pointer list-none items-start justify-between gap-6 text-teal">
            {faq.question}
            <Plus
              size={20}
              aria-hidden="true"
              className="faq-icon mt-1 shrink-0 text-teal transition-transform duration-300 ease-base group-open:rotate-45"
            />
          </summary>
          <p className="body-3 mt-3 max-w-[62ch]">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
