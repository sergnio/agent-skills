---
name: best-deal
description: Find the best current deal on one or more items, product links, or replacement parts by comparing live prices, discounts, shipping, and fees. Use when the user asks where to buy something cheapest, for a price comparison or price check, whether a better offer or discount code exists, or what a part costs delivered.
---

# Best deal

## Rules

- Keep research read-only. Never sign up, enter an email or phone number, create or use an account, add items to a cart, or place an order. Use public shipping estimates and policies. If a rate requires checkout or personal information, mark it unknown. Send researchers and stores only a country, region or public postal code, and strip account or session parameters from links.
- Link every reported price to the exact product page. Open each page live, select the right variant, and record the date, time, and time zone checked. Trust the live product page over search snippets.
- If a store blocks the browser, look for public sources or search snippets. Mark anything that still lacks live confirmation as **unconfirmed** and keep it out of the verified ranking. Leave out snippet prices without an exact listing URL.

## Steps

1. **Set the comparison.** Use the requested destination, currency, quantity, and variants. State any assumptions, including the shipping region and whether totals include tax. For an ambiguous item, identify the most likely match and compare plausible alternatives separately if they affect the answer. For a replacement part, settle the exact part number before comparing prices: confirm fit for the model revision and any superseded numbers from the manufacturer or a parts diagram, and keep uncertain fits out of the ranking.
2. **Research in parallel.** Spawn two independent researcher sub-agents with the same filled-in [researcher brief](references/researcher-brief.md). Give each its own browser session and keep their findings independent until both report. Set a time limit; if one fails or misses it, fill the gaps directly and disclose the reduced coverage. Use different model families if available. If delegation is unavailable, research directly and disclose the single pass.
3. **Cross-check the results.** Compare both reports, then reopen every exact listing you plan to cite. Confirm the variant, seller, stock, price, offer terms, and shipping at the requested quantity. Resolve discrepancies against live pages and current store terms. Keep used, sample, resale, and aftermarket listings separate from new genuine offers. For an unfamiliar seller, look for independent reputation or brand authorization. Exclude suspected counterfeits and sellers with unresolved trust concerns, and state why.
4. **Rank by delivered price.** Show `item subtotal - applicable discounts + shipping + mandatory fees`, plus tax when the destination makes it known. Label estimates, and list pickup separately. Include email or SMS sign-up savings and other discounts only in combinations supported by current terms. Treat first-order and sign-up discounts as confirmed only when the buyer's eligibility is known. State exclusions, order minimums, shipping thresholds, and membership requirements. Rank only prices the buyer is confirmed to get; show others as conditional, with any new membership fee included. Give per-unit math for packs or multiple quantities. For several items, compare combined orders when shared shipping or order discounts could change the total. Keep unknown totals and out-of-stock offers out of the verified ranking.

## Answer

Reopen the leading listings just before answering. Start with a short summary and the shipping assumptions. Give each item a ranked table with the seller, variant, price, discount, shipping, delivered price, stock, and time checked. Follow each table with a **Best deal** line that states the winning total and any condition, or says that no offer could be verified. If a blocked or unconfirmed lead could beat it, call it the lowest verified offer and say what is unknown.

Then give the exact product links, calculation details, offer and shipping terms, and any gaps that could change the winner. Match links to the corresponding rows and label the source of any unconfirmed lead.
