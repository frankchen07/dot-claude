# 07 SEO, AEO and Speed

Can search engines and AI answer engines find and describe it, and does it load fast? Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages (P2 items: one source, lighter check); frank to correct.*

### 7.1 robots.txt
`site` · **P1** (**P0** if it blocks the whole site) · owned
- **Done when:** `/robots.txt` is plain text, doesn't `Disallow: /` for all agents in prod, and points to the sitemap. The prod homepage isn't `noindex` (header or meta).
- **Check:** preflight `robots` and `noindex`.
- **Why:** the two controls do different jobs, and staging leftovers of either kill a launch. Google: robots.txt manages crawling and "is not a mechanism for keeping a web page out of Google". To keep a page out, use `noindex` or password protection. So a `noindex` left on from staging removes prod from search even with a perfect robots.txt.
- **Sources:** [Google: introduction to robots.txt](https://developers.google.com/search/docs/crawling-indexing/robots/intro)

### 7.2 sitemap.xml
`site` · **P1** · owned
- **Done when:** a sitemap lists every public canonical URL, every listed URL returns 200, and it's submitted in Search Console.
- **Check:** preflight `sitemap`; `needs-evidence` for Search Console submission.
- **Why:** Google: include the URLs "you want to see in Google's search results", meaning the canonical ones, one URL per piece of content. Submitting is "merely a hint", but it's also how you see indexing errors in Search Console.
- **Sources:** [Google: build and submit a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)

### 7.3 Titles, descriptions, canonicals
`site` · **P1** · owned
- **Done when:** every indexable page has a unique `<title>` and meta description and a canonical URL; preview/staging hosts are `noindex`.
- **Check:** read the metadata setup; spot-check 3 pages.
- **Why:** the `<title>` is usually what people see as the search result link. Google: "Make sure every page on your site has a title", descriptive and concise, avoiding vague ones like "Home".
- **Sources:** [Google: title links](https://developers.google.com/search/docs/appearance/title-link)

### 7.4 Structured data (JSON-LD)
`site` · **P2** · owned
- **Done when:** JSON-LD for the site's real entity types (Organization, Product, Article, FAQ, ...) parses and passes Google's Rich Results Test.
- **Check:** preflight `json-ld` (parse only); Rich Results Test for eligibility.
- **Sources:** [Google: intro to structured data](https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data)

### 7.5 AEO (answer-engine optimization)
`site` · **P2** · owned
- **Done when:** robots.txt doesn't accidentally block the AI search crawlers you want to show up in (e.g. `OAI-SearchBot` for ChatGPT search), and you've made a deliberate choice about training crawlers (e.g. `GPTBot`). Nothing AEO-specific beyond 7.1–7.4.
- **Check:** read robots.txt for AI crawler user-agents and blanket `Disallow` rules that catch them.
- **Why:** most AEO advice is unproven. Google says you can ignore llms.txt and other "special" AI markup: it "will neither harm nor help" visibility in Google Search, including its AI features, and foundational SEO is what matters. What *is* real is that crawlers are controlled separately: OpenAI lets you allow `OAI-SearchBot` (search results) while disallowing `GPTBot` (training).
- **Sources:** [Google: AI features and your website](https://developers.google.com/search/docs/appearance/ai-features) · [OpenAI: crawlers](https://platform.openai.com/docs/bots)
- **Unverified:** other AI providers' crawler names and controls. Check each one you care about.

### 7.6 OG images and social cards
`site` · **P1** · owned
- **Done when:** key pages have the Open Graph protocol's four required tags (`og:title`, `og:type`, `og:image`, `og:url`) plus `og:description`, the image loads (1200×630 is the common size), and the link preview looks right when pasted into Slack/iMessage/X.
- **Check:** preflight `og-tags` checks title, description and image on the homepage only. `og:type`, `og:url`, the image loading and the preview are manual: paste a link into a chat.
- **Why:** links get shared before anyone visits; the preview is the first impression. The protocol lists `og:title`, `og:type`, `og:image` and `og:url` as "the four required properties for every page".
- **Sources:** [The Open Graph protocol](https://ogp.me/)
- **Unverified:** the 1200×630 size. Facebook's image doc didn't load for fetching.

### 7.7 Favicon and touch icons
`site` · **P1** · owned
- **Done when:** a favicon loads in the tab and an apple-touch-icon exists.
- **Check:** preflight `favicon`; apple-touch-icon is manual (look for `<link rel="apple-touch-icon">`).
- **Why:** the favicon also shows next to your result in Google Search. Google needs a square icon linked from the home page with `rel="icon"` (or `apple-touch-icon`), at least 8×8px but ideally larger than 48×48px, at a stable URL.
- **Sources:** [Google: favicon in search results](https://developers.google.com/search/docs/appearance/favicon-in-search)

### 7.8 Image optimization
`site` · **P1** · owned
- **Done when:** images are served in modern formats at the displayed size, below-the-fold images lazy-load, and every image has width/height (or aspect-ratio) so nothing shifts.
- **Check:** framework image component or CDN transforms; Lighthouse "properly size images" passes.
- **Why:** images without dimensions are a top cause of layout shift (CLS, 7.10). web.dev: "Always include width and height size attributes on your images and video elements", or reserve the space with CSS `aspect-ratio`, so the browser can allocate the space before the image loads.
- **Sources:** [web.dev: optimize CLS](https://web.dev/articles/optimize-cls)

### 7.9 Caching
`site` · **P1** · owned
- **Done when:** hashed static assets are `Cache-Control: public, max-age=31536000, immutable`; HTML is revalidated or short-lived; personalized responses are never cached publicly.
- **Check:** `curl -sI` an asset and the HTML; compare headers.
- **Why:** `immutable` tells the browser the response won't change while fresh, which is only safe when the URL changes with the content. MDN: "A modern best practice for static resources is to include version/hashes in their URLs", never modifying the resource in place. HTML can't do that, so it has to revalidate.
- **Sources:** [MDN: Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)

### 7.10 Core Web Vitals at launch
`site` · **P1** · owned (ongoing monitoring is 5.6)
- **Done when:** key pages hit "good" LCP, INP and CLS on mobile in Lighthouse/PageSpeed Insights.
- **Check:** PageSpeed Insights on the homepage and the main landing page.
- **Why:** "good" has fixed numbers: LCP within 2.5s, INP 200ms or less, CLS 0.1 or less, measured at the 75th percentile of page loads, mobile and desktop separately. A page passes only if all three meet the target.
- **Sources:** [web.dev: Web Vitals](https://web.dev/articles/vitals)
