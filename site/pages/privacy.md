---
title: Privacy
<!--if:GA_MEASUREMENT_ID-->
description: No accounts or ads. Google Analytics measures use. Your location stays in your browser, and so do your settings unless you turn on push alerts.
<!--endif-->
<!--ifnot:GA_MEASUREMENT_ID-->
description: No accounts, ads or cookies. Visits are counted without identifying you. Your location, and your settings unless you turn on push alerts, stay in your browser.
<!--endif-->
---

# Privacy

Roadbeat is built to need as little information about you as possible. There are no accounts and no advertising. Roadbeat counts how many people use it without cookies and without identifying you, as described under [Analytics](#analytics).<!--if:GA_MEASUREMENT_ID--> It also uses Google Analytics, described below.<!--endif-->

> **In short:** no accounts and no ads. Your location, settings, saved stops and saved places stay in your browser. Roadbeat's server stores nothing of yours except your commute, if you turn on push alerts, and your message, if you send feedback.

## What stays in your browser

Roadbeat saves your preferences in your browser's local storage, on your device only. That includes your notification settings and notification list, your saved stops, recent stops and saved trips, your saved places and their nicknames, the last few results you opened from the search, the road event numbers QLDTraffic listed on your last visit (to mark new ones), your commute (roads, stop, line, time and days) or that you hid the prompt to set one up, when your browser last sent its push subscription, and display choices such as the colour theme, base map, panel size, time format and which dashboard panels show and whether it uses its wall look. Roadbeat never sends this information to a server, except your commute if you turn on [push alerts](#push-alerts-for-your-commute). If you open the [text-only road events page](/roads), your browser also keeps its last copy, so it can show it when you're offline. Clearing your browser's site data for Roadbeat deletes it.

Saved trips, with the names, order and travel modes you give them, stay in this browser too: Roadbeat plans their next departures on your device and never sends them anywhere. So do saved places: Roadbeat counts the road events near them on your device. A map image you save is made on your device and downloaded or shared by you; Roadbeat never receives it. The Globe page and an event's full look also keep the Sentinel-2 satellites' public orbit elements from CelesTrak here for two hours, so Roadbeat doesn't ask CelesTrak again each time; they say nothing about you.

## Your location

Roadbeat asks for your location only when you choose a feature that needs it, such as **Find stops near me**, the map's **Show my location** button, sorting events by distance, fuel prices near you on the timeline, or alerts near you. Your browser asks for your permission first. Roadbeat uses your location inside your browser to sort and filter what you see, and does not send it to any server. If you turn on alerts near you, your chosen location is saved in local storage with your other settings.

## Data sources you connect to

To show live information, your browser requests data from official sources: the Department of Transport and Main Roads (QLDTraffic), Translink, the Queensland Fire Department, Queensland Disaster Management's warnings feed (through Roadbeat's proxy), Brisbane City Council, the Department of Environment, Tourism, Science and Innovation's air quality service when you open a station's history, data.qld.gov.au for crash history, the Department of Local Government, Water and Volunteers' stream gauges and, if you turn those layers on, Geoscience Australia's satellite hotspots, satellite imagery from NASA (Himawari-9, NOAA-20 or Terra) or the Japan Meteorological Agency (Himawari-9), the Queensland Government's aerial photos, Geoscience Australia's Digital Earth Australia catalogue and map service when you open a road event page (sent only the event's published coordinates, to find and fetch its Sentinel-2 picture), CelesTrak for satellite orbit elements when you open the Globe page or an event's full look (nothing about you or the place is sent), the NSW Rural Fire Service, Transport for NSW's road hazards near the border (through Roadbeat's server), Fuel Prices Queensland's service station prices (through Roadbeat's server), the US Joint Typhoon Warning Center and the Queensland Government's speed camera map, which Google My Maps serves from www.google.com, Open-Meteo for the model forecast on a place page, and map tiles from OpenFreeMap. Open-Meteo is sent only the place's coordinates. Brisbane City Council's event images load from its events calendar host, Trumba. Some requests pass through Roadbeat's own small proxy, because those sources do not allow browsers to read them directly. Like any website, these services and Roadbeat's host can see your IP address and the request when your browser connects. Roadbeat does not combine this with any other information.

The **News** tab, the dashboard, and road event and fire pages (for their **In the news** list) read headlines from Roadbeat's own server, which collects them from news publishers' and government feeds. To show who published each report, your browser loads each publisher's small site icon from that publisher's own website, which can see your IP address, as with any website. Council flood camera images load the same way, from each council's camera provider. A road event's page shows the Queensland Government's aerial photo of the event's published point (**Closest look**), so your browser asks the state's imagery server for the photo tiles at that point, which it can see along with your IP address. Opening a report takes you to the publisher's site under its privacy terms.

When you open **Directions** for a place, Google Maps opens in a new tab under Google's own privacy terms.

## Analytics

Roadbeat counts how many people use it, so the count can be shown in the app and so it is clear whether the app is used. Two things count, and neither uses cookies or receives your saved stops, settings or location:

- **Vercel Web Analytics**, run by Roadbeat's host, records page views. It tells visits apart within a day using a hash of your IP address and browser that changes every day, so it cannot identify you or follow you between days. Vercel describes this in its [Web Analytics privacy policy](https://vercel.com/docs/analytics/privacy-policy).
- **The visitor count in the header** comes from Roadbeat's own server. While the app is open, your browser tells the server every five minutes that someone is here. The server counts you under an id made by hashing your IP address, your browser and the date with a secret it keeps, so the id cannot be turned back into your address and changes every day. The id goes into a counter that keeps only an estimate of how many different ids it saw today and in the last ten minutes, and each day's counter is deleted after two days. So that repeated pings from one browser cost the server less, the id is also kept on its own as a marker that you've been counted in the current five minutes, and the marker is deleted after five minutes.

<!--if:GA_MEASUREMENT_ID-->
## Google Analytics

Roadbeat uses Google Analytics to count visits and see which pages and features people use, so it can improve the app. Google Analytics sets cookies in your browser and receives your IP address, your browser and device type, the pages you view and where you came from. Roadbeat does not send it your saved stops, settings or location. Google handles this data under the [Google Privacy Policy](https://policies.google.com/privacy). To opt out, block cookies for Roadbeat in your browser or install the [Google Analytics opt-out add-on](https://tools.google.com/dlpage/gaoptout).

<!--endif-->
## Notifications

The alerts you set in **Notification settings** are created in your browser while Roadbeat is open. If you allow system notifications, your browser shows them. Nothing about them is sent to a server.

## Push alerts for your commute

Push alerts are off unless you turn them on in the **My commute** card. When you do, your browser creates a push subscription: an address at your browser maker's push service (such as Google, Apple or Mozilla) and the keys to encrypt messages to it. Roadbeat sends that subscription to its server together with your commute: the roads, stop, line, usual departure time and days you chose. It does not send your name, your location or anything else you've saved.

The server stores this in a database (Upstash Redis, through Roadbeat's host, Vercel) and uses it only to check the official feeds during your commute window and send you alerts. It also keeps the short ids of alerts it has already sent, so you don't get the same one twice, and when the subscription was last used. Each alert is encrypted and passes through your browser maker's push service to reach you.

To stop anyone filling the database with made-up subscriptions, the server counts how many new subscriptions come from each address in a day, under the same kind of hash as for feedback, and forgets the count after a day.

Turning push alerts off, or removing your commute, deletes your subscription from the server. If your browser withdraws the subscription, for example because you blocked notifications, Roadbeat deletes it the next time it tries to send.

While push alerts are on, your browser re-sends the subscription and commute at most once a day when you open Roadbeat, to show the server it's still in use. An alert that reaches your browser maker's push service counts as use too. A subscription not used for 60 days is deleted from the server; opening Roadbeat again with alerts on sends it afresh. A subscription saved before Roadbeat began keeping this time counts its 60 days from when it began.

## Feedback

If you send feedback from the app's menu, Roadbeat keeps what you wrote, the kind of message you chose, the page you were on and when you sent it, in the same database as push alerts. It does not keep your address or browser. To stop a flood of messages, the server counts how many are sent from each address in a day under a hash of the address, made with a secret as for the visitor count, and forgets the count after a day. An email address is kept only if you give one, and is used only to reply to you. The newest 2,000 messages are kept, and older ones are deleted.

## Changes and questions

If this policy changes, this page will show the change. For questions about privacy, see the [Contact](/contact/) page.
