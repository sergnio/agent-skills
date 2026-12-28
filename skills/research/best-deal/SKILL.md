---
name: best-deal
description: Find the best current deal on one or more items or product links. Compare live prices, discounts, and shipping when the user asks where to buy an item cheapest or whether a better offer is available.
---

# Best deal

## Rules

- Keep research read-only. Never sign up, enter an email or phone number, create or use an account, add items to a cart, or place an order. Use public shipping estimates and policies. If a rate requires checkout or personal information, mark it unknown.
- Link every reported price to the exact product page. Open each page live, select the right variant, and record the date, time, and time zone checked. Trust the live product page over search snippets.
- If a store blocks the browser, look for public sources or search snippets. Mark anything that still lacks live confirmation as **unconfirmed** and keep it out of the verified ranking. Leave out snippet prices without an exact listing URL.

## Steps

1. **Set the comparison.** Use the requested destination, currency, quantity, and variants. State any assumptions, including the shipping region and whether totals include tax. For an ambiguous item, identify the most likely match and compare plausible alternatives separately if they affect the answer.
2. **Research in parallel.** Spawn two independent researcher sub-agents with the same items and [researcher brief](references/researcher-brief.md). Give each its own browser session and keep their findings independent until both report. Use different model families if available. If delegation is unavailable, research directly and disclose the single pass.
3. **Cross-check the results.** Compare both reports, then reopen every exact listing you plan to cite. Confirm the variant, seller, stock, price, offer terms, and shipping at the requested quantity. Resolve discrepancies against live pages and current store terms. Keep used, sample, and resale listings separate from new retail offers. Flag suspected counterfeits with the reason and exclude them from recommendations.
4. **Rank by effective price.** Show `item subtotal - applicable discounts + shipping`. Include email or SMS sign-up savings and other discounts only in combinations supported by current terms. State exclusions, order minimums, shipping thresholds, and membership requirements. Show the public price alongside any conditional price, and give per-unit math for packs or multiple quantities. Keep unknown totals and out-of-stock offers out of the verified ranking.

## Answer

Start with a short summary and the shipping assumptions. Give each item a ranked table with the seller, variant, price, discount, shipping, effective price, stock, and time checked. Follow each table with a **Best deal** line that states the winning total and any condition, or says that no offer could be verified.

Then give the exact product links, calculation details, offer and shipping terms, and any gaps that could change the winner. Match links to the corresponding rows and label the source of any unconfirmed lead.
