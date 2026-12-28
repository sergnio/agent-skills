---
name: appliance-repair
description: Diagnose a broken home appliance and find the exact replacement part. Use when an oven, washer, fridge, dryer, or similar stops working or shows an error code, or when the user wants to identify an appliance from a photo, find its model tag, or get its manual.
---

# Appliance repair

Work from the **model tag**: photos and store names give a likely match, the tag gives the exact one. Until the user reads it to you, call the model unconfirmed and hold off on recommending a part to buy.

## Safety

These come before any step below, and go in the answer whenever they apply.

- **Gas smell:** stop, leave without touching switches or phones inside, and call the gas company from outside.
- **Carbon monoxide alarm, or anyone dizzy or sick near a running gas appliance:** get everyone out and call emergency services.
- **Burning smell, sparks, or scorched wiring:** cut power at the breaker if it is safe to reach, and stop using the appliance.
- **Before opening any panel:** unplug it or switch off its breaker, shut off its gas or water supply if it has one, and let it cool. Have the user confirm the power is off.
- **Send to a professional:** gas valves, gas lines, and regulators; refrigerant systems; the inside of a microwave; anything with a high-voltage capacitor; and any test that needs live voltage with a panel open.

## Steps

1. **Identify it.** Read the photo for brand, fuel, layout, and controls, then search for the closest model. Store brands are often built by another manufacturer, whose manuals and parts then apply. Give the likely model and say what is still unconfirmed.
2. **Find the model tag.** Take the location from the manual for that model, since it varies between similar appliances. Tell the user where to reach, what it feels like, and whether tools are needed. Ask for a photo of the whole tag, and keep the serial number out of searches. When they want to see the spot, follow [Real photos](#real-photos). Done when you have the full model number, including the revision digits at the end.
3. **Get the manuals.** Download the owner's manual, the installation guide, and the tech sheet or service manual if public. Prefer the manufacturer's copy. Open each one, check that it covers the model, and link it with the page numbers that matter. Name any you could not find.
4. **Narrow the fault.** Rule out the manual's simple causes first: settings, locks, power, supply valves. Then ask for the one or two checks that best split the remaining causes, each doable without opening a panel, and say what each result means. Comparing a working half with the broken half is often the best split, such as upper oven against lower. Done when the evidence points to one part, or when only a measurement can decide.
5. **Prove the part is bad.** Use a decisive symptom seen from outside, or a power-off test such as a resistance reading against the tech sheet's range for this model. Say when no published range exists, and when a pass does not clear the part: a weak gas igniter can glow and read normal yet never open the valve. If only a live-voltage test can decide, hand it to a professional.
6. **Match the part.** Look up the full model number in a parts diagram. Confirm the part's position and any superseded numbers with two sources, because sellers mislabel similar parts, such as bake and broil igniters. If sources disagree, have the user read the number off the old part. To compare prices, use the `best-deal` skill if it is installed.
7. **Guide the repair.** Link a video for the same model, or label it as a similar one. List the tools, steps, and the check that proves the fix worked. If the repair would mean loosening a gas fitting, stop there and hand it to a professional.

## Real photos

A manual drawing or a marked-up product picture does not count as a real photo.

- Repair videos show more than image searches. Search `yt-dlp "ytsearch15:<brand> <appliance> model number location" --flat-playlist --print "%(id)s %(title)s"`, then widen to sister brands from the same manufacturer.
- Download a short match at low resolution, make a contact sheet with `ffmpeg -i in.mp4 -vf "fps=1/2,scale=320:-1,tile=5x4" -frames:v 1 sheet.png`, and look at it. That covers the first 40 seconds; lower `fps` for a longer video. Re-download the good match in high resolution and save a full-size still.
- Look at every still before sharing it. Give the user the file and the video link with its timestamp, and say when it shows a similar model.

## Blocked sources

Parts stores and manual sites often return 403 to agents. Try the manufacturer's document server, the store that sold the appliance, or another public source. Give the user the direct link to open themselves when only a blocked page has the answer, and mark anything seen only in a search snippet as unconfirmed.

## Answer

Lead with the next thing the user should do, in plain words and numbered steps they can follow while standing at the appliance. Follow with the likely cause and how sure you are, then links. End with exactly what to send back.
