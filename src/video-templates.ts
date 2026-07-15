/**
 * Video templates — proven Seedance 2.0 prompt scaffolds ported from the Orryn
 * studio template library. The video agent matches a user's brief to the closest
 * template and ADAPTS it (swaps the subject/product/scene, keeps the battle-tested
 * optics/physics/lighting/audio structure) so users get "create from a template"
 * quality instead of a cold-start prompt. Each prompt is a literal starting point,
 * not injected wholesale — the agent rewrites it for the user's actual subject.
 */
export interface VideoTemplate {
  slug: string;
  category: string;
  title: string;
  description: string;
  /** reference-to-video needs a user still (@Image); text-to-video is self-contained. */
  mode: "reference-to-video" | "text-to-video";
  aspect: string;
  duration: string;
  match: string[];
  prompt: string;
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  {
    "slug": "product-shoot-studio-presenter",
    "category": "product",
    "title": "Studio product presenter",
    "description": "A 15s vertical studio product shoot — your character presents and rotates the product on a clean seamless backdrop with soft key light and hero close-ups. Bring your product photo.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "product",
      "studio",
      "product",
      "presenter",
      "vertical",
      "shoot",
      "presents",
      "rotates",
      "clean",
      "seamless"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n[DUAL_REF: character+product]\n\nA polished 15-second vertical studio product shoot. The presenter (@Image1) stands in front of a clean warm-white seamless backdrop with soft professional key light from camera-left and gentle fill. They hold the product (@Image2) at chest height, rotating it slowly so the label and shape read clearly.\n0–4s: Medium shot — @Image1 smiles naturally at camera, lifts @Image2 into frame with both hands, slight tilt so the front label catches the light.\n4–8s: Close-up rack focus — hands and @Image2 sharp, face softly blurred behind; fingers trace the packaging edge; product stays identical to @Image2.\n8–12s: Three-quarter medium — @Image1 turns the product to show the side profile and back, confident presenter energy, subtle handheld micro-movement like a real set.\n12–15s: Hero hold — @Image2 centered in frame at eye level, @Image1's hands framing it cleanly; soft rim light on the product; hold two beats, end.\nStyle: premium e-commerce studio shoot, 24fps, shallow depth of field, no text overlays, no watermark.\nIdentity lock: @Image1 face and look identical throughout; @Image2 product identical — same shape, colors, label, and packaging in every frame.\n\nSEED: 4812"
  },
  {
    "slug": "product-shoot-lifestyle-demo",
    "category": "product",
    "title": "Lifestyle product demo",
    "description": "A 15s vertical lifestyle product shoot — your character naturally uses and demonstrates the product in a bright modern home setting. Bring your product photo.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "product",
      "lifestyle",
      "product",
      "demo",
      "vertical",
      "shoot",
      "naturally",
      "uses",
      "demonstrates",
      "bright"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n[DUAL_REF: character+product]\n\nA 15-second vertical lifestyle product demonstration in a bright modern kitchen-living space with natural window light. The creator (@Image1) casually demonstrates the product (@Image2) the way someone would in a real branded social clip — authentic, not over-produced.\n0–3s: Wide establishing — @Image1 enters frame from the side, product (@Image2) already in hand, warm daylight from a large window.\n3–7s: Medium shot — @Image1 shows how the product is used (open, dispense, apply, pour, or activate — whatever matches @Image2's product type), natural conversational energy, eyes briefly to camera.\n7–11s: Over-shoulder close — camera behind @Image1's shoulder; @Image2 and hands in sharp focus performing the demo action; product stays exactly @Image2.\n11–15s: Return to medium selfie distance — @Image1 holds @Image2 up toward camera with a satisfied nod; soft background bokeh; hold on the product hero beat.\nStyle: lifestyle brand content, iPhone-quality realism, warm natural tones, slight handheld shake, no text overlays, no TikTok UI.\nIdentity lock: @Image1 face identical throughout; @Image2 product identical and clearly identifiable in every shot where it appears.\n\nSEED: 5937"
  },
  {
    "slug": "product-shoot-selfie-review",
    "category": "product",
    "title": "Selfie product review",
    "description": "A 15s vertical UGC-style selfie review — your character talks to camera while showing off the product with casual, friendly energy. Bring your product photo.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "product",
      "selfie",
      "product",
      "review",
      "vertical",
      "talks",
      "camera",
      "while",
      "showing",
      "casual"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n[DUAL_REF: character+product]\n\nA 15-second vertical UGC selfie product review. The creator (@Image1) films themselves on a phone front camera in a cozy, naturally lit room. They hold the product (@Image2) in one hand and the phone in the other — casual, unpolished, real.\n0–3s: Selfie close-up — @Image1 looks into the lens with a friendly \"okay so\" energy, @Image2 visible at the bottom of frame.\n3–7s: They lift @Image2 closer to the camera, rotate it slowly so the branding reads, tap the packaging lightly with a fingernail.\n7–11s: Pull back slightly — @Image1 gestures with @Image2 while talking (mouth moving naturally, no lip-sync precision required), genuine smile, slight head tilt.\n11–15s: Product hero in hand — @Image2 fills the middle third of the frame, @Image1's face softly behind it; they give a small approving nod; end.\nDialogue energy: warm, casual testimonial — not salesy. Example vibe: \"I've been using this every day and I genuinely love it — the quality is so good.\"\nStyle: raw UGC selfie, vertical 9:16, natural daylight, no text overlays, no TikTok UI, no ring light.\nIdentity lock: @Image1 face identical throughout; @Image2 product identical in her hand the whole time.\n\nSEED: 7204"
  },
  {
    "slug": "product-shoot-luxury-marble",
    "category": "product",
    "title": "Luxury marble product shoot",
    "description": "A 15s vertical luxury product shoot — your character unveils the product on a marble surface with warm golden light and slow cinematic moves. Bring your product photo.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "product",
      "luxury",
      "marble",
      "product",
      "shoot",
      "vertical",
      "unveils",
      "surface",
      "warm",
      "golden"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n[DUAL_REF: character+product]\n\nA 15-second vertical luxury product shoot on white Carrara marble with warm golden-hour side light and subtle atmospheric haze. The presenter (@Image1) unveils and showcases the product (@Image2) with slow, deliberate premium energy.\n0–4s: Top-down marble surface — @Image1's manicured hands enter frame placing @Image2 gently on the marble; golden light rakes across the product surface.\n4–8s: Low-angle medium — @Image1 lifts @Image2 toward camera at a slight angle; marble and soft gold bokeh behind; product reflections on the stone.\n8–12s: Macro detail pass — slow orbit around @Image2 in @Image1's hands; label, texture, and hardware catch the light; shallow depth of field.\n12–15s: Final hero — @Image2 centered on marble, @Image1's hands framing it from below then pulling away; product alone in frame for the last beat; hold.\nStyle: luxury skincare / fragrance ad aesthetic, warm amber grade, slow motion on key beats, 24fps, no text overlays, no watermark.\nIdentity lock: @Image1 hands and any visible face match throughout; @Image2 product identical — same packaging, color, and proportions in every frame.\n\nSEED: 8641"
  },
  {
    "slug": "ugc-tumbler-review",
    "category": "ugc",
    "title": "UGC tumbler review (selfie)",
    "description": "A ~15s vertical UGC selfie review — a creator casually shows off and sips an insulated tumbler with a friendly, unpolished testimonial. Bring your avatar + your product.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "ugc",
      "tumbler",
      "review",
      "selfie",
      "vertical",
      "creator",
      "casually",
      "shows",
      "sips",
      "insulated"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA young stylish female influencer (@Image1) is in a cozy modern apartment with soft natural daylight. She records herself using the front camera of her phone (selfie mode), holding the phone in one hand and an insulated tumbler (@Image2) in the other. The camera has slight natural hand movement, casual framing, and feels real and unpolished.\nShe looks directly into the camera, relaxed and natural, like talking to a friend. While speaking, she casually rotates the tumbler, shows the handle and lid, lightly taps it, and takes a small sip.\nDialogue (natural, calm, ~15 sec): \"I've been using this tumbler every day lately, and I didn't expect to like it this much. My drinks stay cold literally all day, which is kind of crazy. It doesn't leak, it fits in my car, and the handle is actually super comfortable. I just end up taking it with me everywhere now.\"\nIdentity lock: keep @Image1's face and look identical throughout; keep the product from @Image2 identical and clearly identifiable in her hand the whole time. UGC selfie style, vertical 9:16, iPhone front camera, natural daylight, no text overlays, no TikTok UI, raw footage.\n\nSEED: 2731"
  },
  {
    "slug": "ugc-pet-app-review",
    "category": "ugc",
    "title": "UGC pet-app review",
    "description": "A 10s vertical UGC TikTok ad — a pet-mom creator hypes a pet-tracking app, flips to the app screen, then hugs her puppy. Bring your avatar + the app screen.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "10",
    "match": [
      "ugc",
      "review",
      "vertical",
      "tiktok",
      "creator",
      "hypes",
      "tracking",
      "flips",
      "screen",
      "then"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 10] | [RESOLUTION: 1080p]\n\nA 10-second TikTok UGC ad, vertical 9:16, iPhone, one take, cozy afternoon setup.\n0:00–0:02 | Selfie close-up, front camera, the creator (@Image1) — young woman, no-makeup look, oversized cream cotton t-shirt, sitting on a deep blue velvet tufted sofa, vintage art posters softly out of focus behind her, warm afternoon sunlight from a balcony window. She tilts her head and gives a soft excited smile straight into the lens. Gentle \"omg you guys\" energy.\n0:02–0:07 | Camera flips to the iPhone screen showing the app (@Image2), static, no scrolling. Her finger taps the \"Activity monitoring\" and \"Nutrition\" sections of the pet-tracking app. \"Okay so — I found this app that tracks literally everything about my dog. Activity, nutrition, GPS, sleep quality. And he has never been healthier, look at his stats. This is actually life-changing for pet moms.\"\n0:07–0:10 | Camera flips back to her face, now sitting on a beige patterned rug hugging her young German Shepherd puppy from the side, cheek pressed against his fluffy head, both looking into the camera. Puppy has perky ears, bright eyes, glossy golden-brown coat, pink tongue out, small black GPS collar. She grins widely, scratching behind his ear. \"Go download it, I'm serious. My baby says hi.\" Dog licks her cheek. End.\nWarm natural sunlight, sheer curtains glow, silver arc lamp and glass coffee table in frame. Identity lock: keep @Image1's face and look identical; keep the app screen from @Image2 clearly visible when shown. No text overlays, no TikTok UI, raw footage. Soft affectionate pet-mom tone building into genuine love and excitement.\n\nSEED: 4188"
  },
  {
    "slug": "luxury-bag-unboxing-pov",
    "category": "ugc",
    "title": "Luxury bag unboxing (POV)",
    "description": "A ~18s vertical POV unboxing — a designer handbag tossed on a bed, dustbag pulled, product revealed and admired in fast handheld jump cuts. Bring your bag/product (hands-only, no on-camera person).",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "18",
    "match": [
      "ugc",
      "luxury",
      "unboxing",
      "vertical",
      "designer",
      "handbag",
      "tossed",
      "dustbag",
      "pulled",
      "product"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 18] | [RESOLUTION: 1080p]\n\nA POV UGC luxury bag unboxing, vertical 9:16, iPhone front-camera realism, natural high-end lifestyle. Hands-only, no on-camera person.\nHOOK (0–2 sec) POV handheld shot, slightly shaky. A bright shopping bag with gold text gets tossed onto a white unmade bed from above — lands with a satisfying thud, tissue paper rustling. Natural bedroom lighting, warm tones. Authentic, raw, no tripod.\nJUMP CUT 1 (2–4 sec) Close-up hands grabbing the shopping-bag handles, pulling it closer. Camera slightly out of focus then snaps sharp. Nail polish, casual outfit visible at the edges. Breathing audible.\nJUMP CUT 2 (4–7 sec) Hands pull out the cloth dustbag. Fabric sliding sound. Slow squeeze of the dustbag, then a quick reveal yank.\nJUMP CUT 3 (7–12 sec) The handbag (@Image1) drops onto the bed in full frame. Chain strap clinks and settles. Camera circles the product quickly — chaotic but intentional. Natural window light catches the hardware.\nJUMP CUT 4 (12–18 sec) Extreme close-up: fingers running across the grainy leather texture of @Image1. The clasp swings. Chain strap draped over the hand — slow pan up the arm.\nOUTRO (18–22 sec) The bag held up toward camera with both hands — full reveal of @Image1. Slight smile reflected in a mirror behind. Shopping bag and dustbag visible on the bed in the background.\nIdentity lock: the handbag stays exactly @Image1 — same color, leather, and hardware — throughout. Style: UGC luxury, iPhone front camera, natural high-end lifestyle. No brand logos, no text overlays, raw footage.\n\nSEED: 9471"
  },
  {
    "slug": "gold-bracelet-tryon",
    "category": "ugc",
    "title": "Gold bracelet try-on (iPhone)",
    "description": "A 15s vertical iPhone UGC — a creator shows off a gold cuff bracelet on her wrist with a soft, casual testimonial in luxury daylight. Bring your avatar + the bracelet.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "ugc",
      "gold",
      "bracelet",
      "iphone",
      "vertical",
      "creator",
      "shows",
      "cuff",
      "wrist",
      "soft"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nStyle: UGC luxury, iPhone front camera, natural high-end lifestyle.\nA young stylish woman (@Image1) is inside a modern luxury mansion (large windows, soft sunlight, neutral tones, minimal expensive interior). Shot on iPhone front camera, vertical 9:16, Apple HDR, slightly overexposed highlights, realistic skin texture, natural lens distortion, no cinematic grading. She is wearing a gold cuff bracelet (@Image2).\nAction: she brings her wrist closer to camera — \"Okay… I didn't expect to like this this much.\" She rotates her wrist; light reflects naturally.\nDialogue: \"It's super simple, but it looks really expensive.\" She adjusts it. \"And it goes with literally everything.\" She looks into camera: \"I've been wearing it every day.\"\nDetails (IMPORTANT): natural iPhone highlight roll-off; slight exposure flicker when the hand moves; realistic reflections on gold; subtle handheld micro shake; no perfect studio lighting.\nIdentity lock: keep @Image1's face identical and the bracelet exactly @Image2 throughout.\n\nSEED: 6502"
  },
  {
    "slug": "jewelry-asmr-unboxing",
    "category": "ugc",
    "title": "Jewelry ASMR unboxing",
    "description": "A 15s vertical silent ASMR unboxing — an overhead, hands-only reveal of a delicate necklace from a theatrical pop-up box on white silk. Bring your jewelry piece (no on-camera person).",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "ugc",
      "jewelry",
      "asmr",
      "unboxing",
      "vertical",
      "silent",
      "overhead",
      "hands",
      "only",
      "reveal"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA 15-second vertical (9:16) ASMR-style jewelry unboxing video. Top-down overhead camera angle throughout. The surface is draped in soft white silk or satin fabric with gentle folds and creases creating elegant light and shadow. Soft diffused natural daylight, warm tone. No text overlays, no logos, no branding. Silent visual ASMR — slow, theatrical, satisfying.\n0–3s: A striking matte red square gift box sits centered on the white silk. The box has a theatrical design — on the lid, a silver heart-shaped clasp with a keyhole in the center, surrounded by four small decorative square patches with graphic black-and-white optical patterns. A white satin ribbon trails loosely from under the box across the silk. Her hands (natural nails, no polish, one thin gold ring) enter frame from the bottom and gently touch the sides of the box, fingers tracing the heart clasp. She slowly turns the heart clasp — it clicks open with a satisfying motion.\n3–7s: She opens the box — but it doesn't open like a normal lid. The box unfolds outward like a book or a theater stage, the front panel swinging open on a hinge to reveal an elaborate inner scene. Inside is a miniature diorama: a deep navy blue backdrop painted with gold shooting stars and pink paper-cut clouds at the bottom — like a tiny magical night-sky theater. In the center, suspended on a small hook, hangs the jewelry piece (@Image1) — a single delicate necklace. The diorama catches the light — gold foil stars shimmer, the pendant slowly sways. Her hands pause, letting the viewer take in the reveal.\n7–10s: She carefully unclips the necklace (@Image1) from its display hook inside the diorama. She lifts it out slowly — the thin chain catches the light as it rises from the blue backdrop. She drapes the necklace across her open palm over the white silk, the pendant dangling between her fingers. She turns her hand slightly so the pendant rotates and catches the light from different angles.\n10–13s: She lays the necklace down on the white silk in a gentle S-curve. She picks up the open box and tilts it toward camera — showing off the inner diorama scene one more time: the navy sky, gold stars, pink clouds. The box's theatrical pop-up construction is visible — layered paper-cut elements creating depth.\n13–15s: Final flatlay — the open box sits at the top of frame, its diorama interior visible like a tiny stage. The necklace (@Image1) lies on the white silk below in an elegant curve. The white ribbon trails diagonally across the frame. Her hand gently adjusts the pendant one last time, then slowly pulls away. The silk catches a gentle highlight. Hold. End.\nStyle: aesthetic jewelry unboxing / visual ASMR. Overhead POV, only hands visible. The packaging is theatrical — an interactive box that opens like a storybook to reveal a miniature paper-cut diorama. Identity lock: the jewelry piece stays exactly @Image1 throughout. Color palette: matte red box, navy interior, gold foil, pink paper clouds, silver jewelry, pure white silk. Intimate, luxurious, deeply satisfying. No brand names visible.\n\nSEED: 3920"
  },
  {
    "slug": "neon-tryon-haul",
    "category": "ugc",
    "title": "Neon try-on haul",
    "description": "A 15s vertical UGC try-on haul — a creator dresses into a monochrome-plus-neon outfit across quick mirror jump cuts, ending on an editorial pose. Bring your avatar + the outfit.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "ugc",
      "neon",
      "haul",
      "vertical",
      "creator",
      "dresses",
      "monochrome",
      "plus",
      "outfit",
      "across"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA 15-second vertical (9:16) UGC try-on video filmed on a smartphone. The creator (@Image1) stands in front of a full-length mirror in a minimalist bedroom — neutral beige walls, natural daylight from a window. Handheld selfie-style camera, authentic influencer energy, slightly warm tones.\n0–3s: She faces the mirror camera in a simple white tee and shorts. She holds up the outfit pieces (@Image2) on hangers — showing them to camera with a \"watch this\" expression, raises an eyebrow playfully.\n3–5s: Quick jump cut — she's now wearing the fitted black short-sleeve top with a mock neckline, slightly structured at the waist. She adjusts the hem, turns side to side checking the fit in the mirror.\n5–8s: Another jump cut — she pulls on the black-and-white horizontal striped knit mini skirt, tugging it over her hips, body-con and short. She adjusts the waistband and does a quick spin to show the fit.\n8–11s: Jump cut — the full outfit is complete: bright neon yellow opaque tights and matching neon yellow pointed-toe stiletto pumps, plus retro oval sunglasses with yellow-amber lenses. She steps back to show the full look head to toe and does a confident slow turn, hand on hip.\n11–15s: She faces the mirror straight on and strikes a final pose — chin slightly up, deadpan editorial expression through the yellow sunglasses. She holds the pose, then breaks into a small satisfied smile and reaches toward the phone as the video cuts.\nStyle: authentic UGC / TikTok try-on haul. Quick jump cuts between each stage of getting dressed. Handheld slight camera shake, natural bedroom lighting, no ring light. The outfit (@Image2) is the star — monochrome top half against a bold neon-yellow bottom half, effortlessly cool, editorial-meets-street. Identity lock: keep @Image1's face identical and the outfit pieces exactly @Image2. No text, no logos, no filters.\n\nSEED: 7714"
  },
  {
    "slug": "ugc-skincare-website-review",
    "category": "ugc",
    "title": "UGC skincare site review",
    "description": "A 15s vertical UGC skincare review — a creator talks up a clean-beauty brand, flips to its website, then shows her glowing skin. Bring your avatar + the website screen.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "ugc",
      "skincare",
      "site",
      "review",
      "vertical",
      "creator",
      "talks",
      "clean",
      "beauty",
      "brand"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA 15-second UGC skincare review, vertical 9:16, selfie handheld, bright airy room with natural daylight, flowers/plants in the background.\n0:00–0:04 | Selfie handheld, the creator (@Image1) close-up facing the front camera — hair with a flower clip, white knit top, clean dewy skin, soft makeup. She's at a desk, a laptop open behind her with the brand's website (@Image2) visible and slightly out of focus over her shoulder. A wireless lav mic clipped to her top. Excited but soft energy: \"I've been using this skincare brand for two weeks now and I have to talk about it.\"\n0:04–0:09 | She flips the camera to show the laptop screen — the website (@Image2) clearly visible, clean editorial beauty photos and a product grid. Her hand enters frame pointing at products on screen. \"Look — everything is clean beauty, the packaging is gorgeous, and the glow serum actually works. My skin has never been this dewy.\"\n0:09–0:12 | Camera flips back to her face. She touches her cheek with one finger, tilting her face to show her skin in the natural light. \"Like look at this. No filter.\" Slight genuine smile.\n0:12–0:15 | She nods, calm satisfied expression. \"Honestly just go check it out.\" End.\nIdentity lock: keep @Image1's face identical; keep the website from @Image2 clearly readable when shown. She talks at normal conversational speed — soft, genuine, not hype-y. Skincare-creator energy. No text overlays, no TikTok UI, raw footage.\n\nSEED: 5046"
  },
  {
    "slug": "ugc-car-rental-app-review",
    "category": "ugc",
    "title": "UGC car-rental app review",
    "description": "A 10s vertical UGC ad — a creator shows how fast he rented a car via an app, flips to the app, then pans up to the real car. Bring your avatar + the app screen.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "10",
    "match": [
      "ugc",
      "rental",
      "review",
      "vertical",
      "creator",
      "shows",
      "fast",
      "rented",
      "flips",
      "then"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 10] | [RESOLUTION: 1080p]\n\nA 10-second UGC car-rental app review, vertical 9:16, handheld selfie, outdoor daylight, urban street setting.\n0:00–0:03 | Selfie handheld, the creator (@Image1) — casual streetwear, standing outside on a street, a rental car parked behind him slightly out of focus. He looks at camera casually: \"Bro I literally just rented this car in two minutes.\"\n0:03–0:07 | He flips the camera to show his phone screen — the car-rental app (@Image2), a map screen with car pins and a car card visible at the bottom. His thumb taps the \"Book Now\" button on screen. Then he pans the camera up from the phone to the actual car parked right there on the street. \"Found it on the app, walked here, unlocked it. That's it.\"\n0:07–0:10 | Camera flips back to his face. Slight smirk, nods. \"Fifteen bucks an hour. I'm not giving this back.\" End.\nIdentity lock: keep @Image1's face identical; keep the app screen from @Image2 clearly visible when shown. He talks relaxed and low-energy — not selling, just showing. No text overlays, no TikTok UI, raw footage.\n\nSEED: 8359"
  },
  {
    "slug": "summer-crew-golden-hour-mv",
    "category": "ugc",
    "title": "Golden-hour summer crew MV",
    "description": "A ~20s cinematic music-video montage — five friends dance through sunlit summer locations across 20 anamorphic cuts with a recurring jump-clap-spin hook, building to a sprinkler-burst bullet-time finale. No reference needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "20",
    "match": [
      "ugc",
      "golden",
      "hour",
      "summer",
      "crew",
      "cinematic",
      "music",
      "montage",
      "five",
      "friends"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 16:9] | [DURATION: 20] | [RESOLUTION: 1080p]\n\nAnamorphic 65mm lens, photorealistic, IMAX quality, no CGI feel, no plastic surfaces, natural film grain, warm sun-soaked color grade, golden-hour summer light, saturated summer tones, amber highlights, cinematic motion blur on fast elements only.\nFive people moving through sunlit locations across one endless summer afternoon. Wardrobe stays consistent throughout: one in a bucket hat and tee, one in a colorful patterned shirt, one in denim overalls, one in a cropped tee and shorts, one in a metallic windbreaker. Loose joyful movement, real laughter, always playing off each other. A signature group move — a synchronized jump-clap-spin — recurs in every location as the visual hook. Warm directional sun, long soft shadows, gentle haze, dust and water spray catching light.\nC1 — Wide sunlit porch, five figures sprawled lazy, one stretches, the day kicks off, warm sun flare, slow push-in. 50% slow motion.\nC2 — Close on sneakers hitting porch steps, sunlight raking low.\nC3 — Convenience store, crew bursting through aisles with snacks, handheld follow, grinning.\nC4 — Tight on hands grabbing cold sodas, condensation, fluorescent meeting sunlight.\nC5 — Speed ramps from 50% to full 100% as the crew spills onto the sidewalk.\nC6 — Sidewalk, crew dancing down the pavement in a loose line, signature jump-clap-spin first time.\nC7 — Low tracking alongside stamping feet, long shadows, sun flare cutting across.\nC8 — Empty basketball court, full crew unison dance, ball bouncing on the beat.\nC9 — Camera orbits the crew fast and low, anamorphic flare across frame.\nC10 — Tight on one spin, fabric flaring, motion blur.\nC11 — Car windows-down, crew seat-dancing, hair in the wind, hands out the window, light strobing through.\nC12 — Close on a face laughing, warm light flickering.\nC13 — Pier boardwalk, loosest happiest dancing, water glittering behind, flare everywhere.\nC14 — Wide, signature move again on the beat, water sparkling in the sun.\nC15 — DROP: backyard, sprinkler spray catching sun, water droplets bursting, full crew jumping together.\nC16 — Low ground-level tracking past feet, water spray kicking up, sun refracting through droplets.\nC17 — Bullet time: camera rotates 180° around the crew mid-jump, water droplets frozen glittering, then snaps back to full speed.\nC18 — Crew lands into the groove, fastest movement, biggest energy.\nC19 — Whip pan, heavy motion blur smear, crew hitting the signature move a final time.\nC20 — Camera locks completely still, two seconds of pure stillness, the five piled together laughing, sun flaring low behind, frozen on summer joy.\nPractical sunlight only, physics simulation — water spray and droplet burst, dust in sunbeams, fabric flare on spins, hair reacting to wind. Anamorphic 65mm, cinematic motion blur, joyful Hollywood music-video cinematography, photorealistic textures.\n\nSEED: 1190"
  },
  {
    "slug": "pink-studio-pop-mv",
    "category": "ugc",
    "title": "Pink studio pop MV",
    "description": "A 15s high-key pop music-video — a lead singer and three dancers perform in a bright pink confetti studio across 7 anamorphic shots with a drop and a bullet-time spin. No reference needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "ugc",
      "pink",
      "studio",
      "high",
      "music",
      "lead",
      "singer",
      "three",
      "dancers",
      "perform"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\n[S1 — CINEMATIC INFRASTRUCTURE]\nCamera: anamorphic 35mm, T1.8, 2.39:1, oval bokeh, warm pink horizontal lens flares, natural film grain.\nLight: warm daylight from large windows mixing with soft pink neon strips, bright high-key base, gentle bounce, glossy floor reflection.\nGrade: bright airy base, lifted blacks, saturated rose and bubblegum pink, warm highlights, joyful high-key finish.\nTexture: glossy blush-pink epoxy floor, pale pink wall panels, confetti and dust catching sunbeams at mid-height.\n[S2 — ENVIRONMENT]\nBright open pink studio loft. Tall windows flooding warm daylight, soft pink neon tracing the walls, glossy reflective floor mirroring the light. Pink confetti drifting through the air, thin haze catching sunbeams.\n[S3 — LEAD]\nOne singing lead, front and center. Oversized cropped white tee, high-waist pink satin trousers, white platform sneakers, silver chain detail. Loose joyful posture, bright real smile, eyes to lens.\n[S4 — CREW]\nThree backing dancers framing the lead. Dancer A in a pink bomber jacket, Dancer B in a colorful patterned shirt, Dancer C in a metallic silver windbreaker. Loose bouncy choreography, grinning, never blocking the lead.\n[S5 — SHOT SEQUENCE]\nShot 1 [0-3s]: Wide 24mm hero frame, lead centered, crew loose behind, lead mouthing the hook (wide framing, no tight mouth close-up), slow steadicam dolly-in, confetti drifting, warm pink flare. 40% slow motion easing to full speed.\nShot 2 [3-5s]: Fast alternating medium shots, lead bouncing through the hook kept at medium distance, cut to crew popping into sync, rapid playful MV rhythm.\nShot 3 [5-7s]: Low-angle 18mm tracking, camera sweeps 180° at floor height, platform soles and stamping feet filling the lower frame, crew jumping, confetti kicking up, glossy floor doubling the figures.\nShot 4 [7-9s]: Side-angle 40mm parallel glide, lead delivering the hook in profile, then whip-pan to a frontal rush-in as the lead pivots to lens, crew throwing hands up behind.\nShot 5 [9-11s]: DROP. Wide 24mm, pink neon blooms brighter for one beat, confetti bursts, full crew unleashed jumping with the lead, bright frame flash.\nShot 6 [11-13s]: Bullet time, camera rotates 180° around the group mid-jump, confetti frozen in air, then snaps back to full speed.\nShot 7 [13-15s]: Final sequence, fast frontal/side cuts on each beat, high-speed dolly rush-in on 24mm, lead and crew hit a fun group pose, confetti raining, then settle grinning center-frame, chin up.\n[S6 — FINAL FRAME]\nCenter-frame medium-wide, lead stationary with crew flanking, confetti settling, glossy floor pooling warm pink reflection, soft anamorphic flare crossing horizontally at eye level, everyone frozen mid-celebration.\n\nSEED: 6628"
  },
  {
    "slug": "desert-giant-spider-assault",
    "category": "cinematic",
    "title": "Giant desert spider · military assault",
    "description": "A 15-second photoreal war-film sequence — a US squad opens fire on a colossal backlit spider creature in a dust-hazed desert as it spears the sand and scatters the line across 6 anamorphic cuts. Your reference image sets the creature + location.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "giant",
      "desert",
      "spider",
      "military",
      "assault",
      "photoreal",
      "film",
      "sequence",
      "squad"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nStyle: 8K photorealistic, anamorphic widescreen, gritty war-film grade, fine grain.\nLighting: harsh high desert sun blown out behind dust haze, the creature backlit and rim-lit, soldiers and vehicles lit by hot bounce off pale sand, deep contrast.\nColor: bleached pale-gold sand and white sky, dusty-brown chitin, olive-drab and tan military gear, muzzle-flash and tracer-orange as the only saturated accent.\nCamera: anamorphic cine optics, horizontal flares off the sun, real motion blur, violent handheld energy.\nSkin: soldiers' faces pore-level real — sweat, grit, sunburn flush, dust caked in the creases.\nActing: real combat fear and discipline — shouting orders, flinching, bracing into recoil, eyes wide at the thing above them.\nPhysics: the spider has colossal mass — legs spear the ground and kick up debris, soldiers scatter with real inertia, sand bursts under impacts, casings and dust fly with gravity.\nComposition: the creature towers in the upper frame, soldiers small at ground level, depth from foreground troops to the hazed creature to white sky.\nContinuity: same giant spider, same pale desert and dust haze, same harsh backlit sun across all cuts.\nTechnical: 24fps, ultra high detail, smooth heavy motion.\nAudio: diegetic only — automatic gunfire, shouted commands, a deep guttural shriek, sand-bursts, vehicle engines, concussive impacts.\n\nSCENE CONTEXT\nA US military squad in an open desert opens fire on a colossal spider-like creature; it advances through their lines, spearing the sand with its legs and scattering soldiers and vehicles.\n\nACTIVE REFERENCES\n@Image1: the creature and the location — an enormous spider-like beast, long thin spindly chitinous legs, hunched dark body and segmented fanged head, standing in a pale dust-hazed desert with a blown-out white sky behind it, sand and debris kicked into the air around its feet. 100% matches the reference. Stands as tall as eight humans stacked head to toe.\n\nLOCATION MAP\nForeground: soldiers prone and crouched in tan-and-olive gear, a desert vehicle, sandbags. Midground: open sand churned with dust. Background: the towering backlit creature in the haze, white sky above. Camera works at ground level among the troops, sun and creature ahead. Movement runs toward the camera as the creature advances.\n\nFIRST FRAME / BLOCKING\n@Image1 creature mid-frame, towering and backlit, legs spread and spearing the sand, debris falling around its feet. Soldiers crouched and prone in the foreground, rifles raised toward it.\n\nFORMAT MODE\nSequence of 6 cuts, no timecodes. Cuts only at the specified points, the camera does not cut on its own.\n\nOPTICS\nCUT 1 — EWS 84° hard wide. CUT 2 — MS 47° among the troops. CUT 3 — ECU 12° on a soldier's face. CUT 4 — WS 63° tracking a leg-strike. CUT 5 — CU 18° on the creature's head. CUT 6 — EWS 84° reverse wide. No drift mid-segment.\n\nCAMERA\nLow ground-level operator among the soldiers, violent handheld with 1–2cm tremor under fire, a hard whip-follow on the leg-strike, a slow ominous push on the creature's head, ending on a high wide pull as the line breaks.\n\nACTION\nCUT 1 — the creature looms backlit in the dust haze, legs planted, the squad spread below it; muzzle-flashes ripple across the foreground as they open fire at the body.\nCUT 2 — soldiers crouch and fire, casings flying, one shouting and pointing, tracer-orange streaking up into the haze toward the dark body.\nCUT 3 — a single soldier's face fills the frame, eyes locked upward, jaw clenched, dust and sweat on his skin, recoil shaking his shoulders.\nCUT 4 — a massive leg spears down at 70 km/h, punching into the sand right beside the camera, a soldier diving clear as a wall of sand and debris bursts upward.\nCUT 5 — the creature's fanged head lowers into frame, mandibles flexing, a deep guttural shriek, dust streaming off its chitin against the white sky.\nCUT 6 — the camera pulls high and wide, the line of soldiers scattering and falling back, the creature striding forward through the broken formation, dust rolling across the whole desert.\n\nPHYSICS\nThe creature reads as immense — each leg-strike cracks the ground and throws sand on gravity arcs. Soldiers move with real weight, diving and rolling. Gunfire kicks casings and recoil. Dust hangs and layers, density building from 30% to 60% across the cuts.\n\nLIGHTING\nHard sun blown out behind the dust, creature in heavy backlit silhouette with bright rim, soldiers lit by hot sand bounce, muzzle-flash and tracers the only saturated warm punch; WB 5600K held across all cuts.\n\nAUDIO\nSustained automatic gunfire and shouted orders throughout, a deep guttural shriek on CUT 5, heavy sand-burst impacts on CUT 4, engines and panic rising into the wide on CUT 6.\n\nPOSITIVE LOCKS\nCreature stays a colossal backlit spider with long thin spindly legs and a fanged segmented head in every cut. Pale dust-hazed desert with blown-out white sky identical throughout. Soldiers stay in olive-and-tan US military gear. Muzzle-flash and tracers stay the only saturated color. Scale stays colossal — the creature towers as tall as eight humans stacked.\n\nSEED: 4417"
  },
  {
    "slug": "jungle-temple-trio-treasure",
    "category": "cinematic",
    "title": "Jungle temple treasure trio (animated)",
    "description": "A 15-second Pixar-style 3D-animated montage — three goofy creatures discover a glowing treasure map in an overgrown jungle temple across 6 shots with dialogue, ending on a sheepish reveal. Your reference sets the opening frame + look.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "jungle",
      "temple",
      "treasure",
      "trio",
      "animated",
      "pixar",
      "montage",
      "three",
      "goofy"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nmontage, multi-shot 3D animated feature film, Don't use one camera angle or single cut, vibrant glossy CGI render, Pixar-quality stylized animation, expressive cartoon character performance, subsurface-scattered fur and skin, cinematic lighting, sharp focus, high detail texture, depth of field mastery, dappled bright daylight, lush saturated jungle palette\n\nIn a lush overgrown jungle temple bathed in dappled bright daylight, three goofy creatures stand among giant mushrooms and mossy ancient ruins. A big shaggy orange horned monster with a rolled bedroll on his backpack bounces with excitement, a small round blue scaly dragon with little dorsal spikes clutches a glowing old treasure map in his clawed hands, and a towering mossy tree-creature with a goofy wide-eyed grin looms behind them. A tiny green creature peeks from the ferns in the foreground. The look is stylized 3D animated feature quality — vibrant, glossy, soft and warm, with playful expressive character animation.\n\nShot 1: Medium shot with a smooth playful push-in, the shaggy orange monster bounces on his feet and waves both furry arms overhead with a huge toothy grin, green eyes sparkling. Bursting with excitement he says: \"Okay — today's the day, I can feel it in my fur!\"\n\nShot 2: Close-up, the little blue dragon holds the old map up close as the parchment glows warm gold under his clawed fingers, his eyes darting across it then snapping wide. He taps the map and whispers: \"Wait... the lost chamber — it's real.\"\n\nShot 3: Wide shot, the whole trio reacts together as the blue dragon thrusts a claw dramatically toward the overgrown temple, the orange monster gasping with joy and the towering tree-creature beaming behind them, while the tiny green creature pops up out of the ferns with wide eyes. They all gasp: \"WHOA!\"\n\nShot 4: Medium tracking shot bouncing along with them, the excited trio surges forward in a huddle, the orange monster sprinting in place and kicking up leaves and petals, the dragon clutching the map to his chest. The orange monster shouts back gleefully: \"Last one there hatches a rotten egg!\"\n\nShot 5: Close-up insert, the tree-creature's giant mossy foot slowly lifts off the ground to reveal a glowing golden treasure chest squashed into the moss right underneath it, soft light spilling out around it.\n\nShot 6: Wide shot, the orange monster and blue dragon screech to a frozen halt and stare slack-jawed at the chest under the tree-creature's foot, a beat of stunned silence, the tiny green creature face-palming in the ferns. The tree-creature gives a sheepish little wave and grins: \"...Was it important?\"\n\nTotal: 15s / 6 shots / 16:9\n@Image1 is the starting frame and the lighting/look reference.\n\nSEED: 7781"
  },
  {
    "slug": "mirror-shard-dance-fracture",
    "category": "cinematic",
    "title": "Mirror-shard dance fracture",
    "description": "A continuous one-take — a woman dances in green-gold backlit mist as the frame splinters into slowly rotating mirror shards, each holding her in a distinct impossible state, never reassembling. Your reference sets the woman + look.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "mirror",
      "shard",
      "dance",
      "fracture",
      "continuous",
      "take",
      "woman",
      "dances",
      "green"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nSCENE CONTEXT\nOpen on @Image1 — a young woman with long damp auburn hair dancing slowly in a dark space, lit from behind, fine mist and water droplets drifting in the green-gold backlight around her. Time fractures: the frame splinters into slowly rotating mirror shards, each holding her in a different impossible state, and the fragments stay fractured and turning through to the end — no reassembly. One continuous take. Hold the look of @Image1 throughout — same woman, lighting, palette, grain and atmosphere.\n\nLOCATION MAP\nForeground: the woman from @Image1, from the waist up, slightly off-center to frame-left, in a loose oatmeal-grey linen shirt open at the collar, damp hair clinging to her face and neck, skin lightly wet. Midground: a haze of fine water droplets and atmospheric mist suspended in the backlight around her, each droplet sparkling against the dark, densest in the upper-center; this same lit spray carries into the shards. Background: deep shadow falling to near-black on the right, a soft greenish-gold glow from the upper left where the light sits. No fixed location — a dark void that lets the backlight, mist, droplets and shards carry the frame.\n\nFORMAT MODE\nOne continuous shot, the camera does not cut on its own. The fracturing is a live in-camera transformation of the space itself, never edits. The shards do NOT fold back — once fractured, the image stays splintered and rotating until the end of the take.\n\nOPTICS\nA single roving frame that breathes within the take: opens at a 47° medium field on the dancing woman matching the @Image1 framing, then opens to a 63° wider field as the world splinters so the shard geometry reads with depth, holding wide through to the end. One continuous lens, no hard size jumps. Slight anamorphic character — oval bokeh on backlit droplets, soft horizontal flares where light catches the shard edges.\n\nCAMERA\nLoose handheld easing into a slow Dutch tilt of 15° right, drifting clockwise at 2 km/h throughout. Opens intimate on her dance, then arcs back as the shards spread, then keeps slowly turning through the fractured field to the final frame — never settling back. Shallow depth of field on her at the open; the droplets and shard reflections glitter in soft bokeh.\n\nACTION\nBegin exactly on @Image1: the woman dances slowly and freely, eyes half-closed, one arm rising behind her head, hair swinging damp, fine spray drifting and flaring in the backlight around her. The image then splinters in-camera into slowly rotating mirror shards on mismatched axes — no cut, the frame cracking like glass. Within the turning fragments she appears in impossible states at once, each shard a distinct richly detailed visual, all wreathed in the same lit mist and droplets: in one her body becomes liquid chrome, limbs rippling and reflecting the backlight; in another she dissolves into a slow swarm of glowing water droplets that hang and drift; in another she is carved from cool wet marble mid-pose, still and statue-like; in another she splits into stacked translucent layers, each offset like a hologram, water beading on every layer; in another she grows tall and colossal, a silhouette filling the shard against the green-gold glow; in another she is wrapped in slow-orbiting rings of mist and sparkling droplets. The shards also hold warped slivers of her face, damp hair, and the backlit spray. They turn slowly, multiplying into a few precise refracted planes — deliberate, never chaotic — and keep rotating, holding the fractured composition all the way to the final frame, never reassembling.\n\nPHYSICS\nReal water behavior throughout — droplets fall with true gravity and air drift, varying in size; mist rolls with genuine fluid motion. Chrome flows with surface tension and accurate reflection of the backlight. Glass layers refract and offset with correct optics. Shards hold true reflections that track their rotation. Wet hair clings and swings with weight; droplets bead and run on skin and fabric with surface tension. No CG sparkle — real photographed water and air in light.\n\nLIGHTING\nMatch @Image1 exactly: strong backlight / rim light from the upper left, warm and slightly green-gold, raking through the mist and igniting every droplet into a point of light against the dark, carried into each shard. Soft falloff onto her face to read expression, the rest modeled by contrast. Deep shadow on camera-right falling to near-black. Highlights on wet skin and droplets just under clipping. Prismatic edge-glints fire along shard seams where the backlight catches them; controlled, jewel-like, not garish. Subtle chromatic aberration at the fragment boundaries.\n\nCOLOR\nMatch the @Image1 grade: naturalistic filmic palette, warm skin and auburn hair against a deep near-black background, soft greenish-gold backlight glow, oatmeal-grey linen. Restrained and cinematic — rich blacks, warm highlights only where the light lands, no oversaturation. Real film texture, visible fine grain, no plastic sheen, carried into the shards.\n\nAUDIO\nGlitchy time-stretched tape warble; a jazz saxophone melody played in reverse; a low sub-bass drone underneath; the faint hiss of fine falling water. The fractured texture builds and sustains, holding through to the end with no resolve, a single sharp resonant snap landing on the final frame.\n\nPOSITIVE LOCKS\nThe woman stays the same as @Image1 — long damp auburn hair, oatmeal-grey open-collar linen shirt, lightly wet skin, same face — in every shard. The opening frame is @Image1 itself. Each shard shows a distinct, fully detailed impossible state, never a repeat. The shards never reassemble — the image stays fractured and rotating to the end. Green-gold backlight from upper left holds, deep shadow on the right holds. Mist and droplets stay as real backlit water, never CG sparkle. Naturalistic warm filmic palette and visible grain match @Image1. One continuous shot, the camera does not cut on its own; the fracture is an in-camera transformation, not edits.\n\nSEED: 3358"
  },
  {
    "slug": "jungle-lab-mantis-escape",
    "category": "cinematic",
    "title": "Jungle-lab mantis escape",
    "description": "A 15-second 1980s creature-thriller — a field scientist fights a colossal praying mantis through a ruined jungle laboratory in three clear beats, ending on an electric-cable escape. Bring two references: the scientist and the lab location.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "jungle",
      "mantis",
      "escape",
      "1980s",
      "creature",
      "thriller",
      "field",
      "scientist",
      "fights"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\n@Image1 is the exact woman: beautiful field scientist, safety glasses pushed into her hair, khaki field shirt with rolled sleeves over a tank top, cargo trousers, a utility belt with vials and a flashlight, lab coat tied at the waist. Keep her face and outfit identical. @Image2 is the exact location: an overgrown ruined jungle laboratory, cracked glass specimen tanks strangled by vines, flickering fluorescent tubes, overturned equipment, a shattered observation window with jungle mist, sparking cables.\n\nCREATURE: a colossal praying mantis, roughly 4 meters tall, glossy green-and-brown segmented chitin, huge spiked raptorial forearms, a triangular head with large black compound eyes and twitching antennae, moving in sharp insectile jerks.\n\nAction (15s, three clear beats, no clutter): (0-5s) The scientist backs between the lab benches with her flashlight as the colossal mantis unfolds from the shadows by the shattered window, its spiked forearms raised, head tilting at her. (5-10s) The mantis strikes a forearm down; she dives under a bench as the spike splits the steel, then she grabs a beaker of chemical and hurls it, splashing the mantis's eyes, and it rears back screeching. (10-15s) She sprints for the door, yanks a sparking severed cable from the wall and jams it against the mantis's leg; it convulses in the electric arc, and she slips out as it thrashes among the toppling tanks.\n\nCamera (technical): Beat 1 — a slow controlled push-in on her with the flashlight, then a smooth reveal craning up the unfolding mantis. Beat 2 — a controlled low angle as she dives and the spike splits the bench, a 90-degree arc as she hurls the beaker, rack focus to the splash. Beat 3 — a smooth tracking shot to the door, the sparking cable jab lighting the scene, then a push-in to a medium on her face. Smooth deliberate camera, 35mm anamorphic lens, motion blur, gentle handheld weight, no chaotic shake.\n\nSmooth fluid 24fps cinematic motion, consistent natural frame rate, motion-blurred but smooth, no stutter, no choppy or dropped frames, no strobing.\n\nLighting: flickering cold fluorescent key with green jungle spill, deep shadows, hot sparking-cable and electric-arc accents, haze. Sickly green and teal grade, Kodak Vision3 500T, 35mm grain, halation, anamorphic flare. Tense 1980s jungle-lab-creature-thriller.\n\nAudio: flickering fluorescent buzz and dripping water, the chittering clicks of the mantis, a sharp chitin-scrape as it unfolds, a steel bench splitting, shattering glass, the mantis's screech, the crackle and zap of the electric cable, her panicked breathing, a tense low orchestral-synth pulse.\n\nSEED: 6629"
  },
  {
    "slug": "exosuit-pilot-warship-dogfight",
    "category": "cinematic",
    "title": "Exosuit pilot · warship dogfight",
    "description": "A 15-second original sci-fi space-combat sequence — a lone exosuit pilot weaves through fire and falling wreckage as a colossal alien dreadnought fires overhead, dodging a blast then rocketing clear of the detonation across 4 cuts. No reference image needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "exosuit",
      "pilot",
      "warship",
      "dogfight",
      "original",
      "space",
      "combat",
      "sequence",
      "lone"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nSTYLE: 8K photorealistic, anamorphic widescreen, original sci-fi blockbuster grade, fine film grain, hyperdetailed. Photorealistic — no 3D render, no game engine, no game-cutscene aesthetic.\n\nCINEMATOGRAPHY: naturalistic master cinematography, kinetic aerial-combat coverage, handheld operator energy motivated by concussive blasts.\n\nLIGHTING: cold neon-cyan key from the exosuit's glow; blinding fiery orange-red from explosions; hard electrical-blue energy arcs; volumetric smoke and beam-light; lens catching sparks and ember-streaks.\n\nCOLOR: 60:30:10 — dominant deep space-indigo and steel-blue (sky & warship hull) 60% / secondary fiery orange-red (explosions & engine cores) 30% / accent electric exosuit-cyan and weapon-blue 10%. Vibrant, high-contrast.\n\nCAMERA: physical cine lens, 180° shutter motion blur, continuous handheld shake motivated by shockwaves; a fast tracking dodge, a hard zoom on the shield flare, a rack-focus, a crane-back to scale. Never static.\n\nMATERIAL: material-level realism — scratched battle-scarred exosuit alloy plating, a rippling translucent energy shield, molten twisting warship debris, glowing thruster vents streaking, sparks and ash raining and clinging to the lens.\n\nPHYSICS: gravity and inertia respected — the pilot's evasion carries real G-force weight, debris falls and tumbles with immense mass, the energy shield ripples and distorts on impact, shockwaves warp the smoke with aerodynamic drag, thruster-wash streaks with velocity.\n\nACTING: the pilot twists and rolls through the chaos with desperate precision, head snapping to track incoming fire, body bracing as the shield takes a hit, then powering upward clear of the blast with locked focus.\n\nCHARACTER DESIGN (original, not based on any franchise):\n- PILOT: a lean figure in a sleek battle-scarred exosuit, glowing cyan energy lines, a reflective glowing helmet visor, thruster packs venting blue flame.\n- WARSHIP: a colossal alien dreadnought, dark riveted alloy lattice, glowing red-orange power-cores, massive energy-beam emitters, shedding fire and debris as it's hit.\n\nCONTINUITY: SAME pilot, SAME warship, SAME sky across all cuts. The warship firing in CUT 1 is the exact one that detonates in CUT 4. The battle stays in the same airspace from start to finish.\n\nTECHNICAL: 24fps real-time, slow-motion on the opening dodge and the final detonation only, ultra high detail, motion accelerating from a violent evasion into a scale-revealing pull-back.\n\nAUDIO (diegetic only, NO MUSIC): the deep thruster roar, concussive layered explosions, the electrical crackle and hum of the shield, a sharp warning klaxon, debris pinging and screeching off the suit, the subsonic groan of the breaking warship.\n\nSCENE CONTEXT\nA lone exosuit pilot weaves through a storm of fire and falling wreckage as a colossal alien warship fires energy beams overhead; the pilot dodges a blast, the shield flaring, then rockets clear as a beam detonates a chunk of the dreadnought.\n\nLOCATION MAP\nForeground: the pilot's exosuit and rippling shield, streaking sparks. Midground: falling molten wreckage and energy beams. Background: the colossal warship firing, a vast burning fleet in deep space-sky. Camera: tracking dodge with the pilot → zoom on the shield-flare → rack-focus to the visor → crane-back to the fleet.\n\nFIRST FRAME / BLOCKING\nThe exosuit pilot blasting upward across frame, an explosion erupting a hair behind, debris and fire streaking toward the lens, the warship's glowing emitters flaring in the background.\n\nFORMAT MODE\nSequence of 4 cuts, no timecodes in output. Cuts only at the specified points; the camera does not cut on its own.\n\nOPTICS\nCUT 1 — MS tracking, the pilot's upward blast. CUT 2 — WS tracking through wreckage. CUT 3 — CU rack-focus to the visor. CUT 4 — EWS crane-back on the fleet. No drift mid-segment.\n\nCAMERA (per cut)\nA fast tracking dodge following the pilot, a weaving track through falling debris, a rack-focus from shield to face, then a wide crane-back revealing the fleet.\n\nACTION (per cut)\nCUT 1 (~3s, slow-motion dodge): IN-MEDIAS-RES the pilot BLASTS upward across frame as an explosion erupts a hair behind, debris and fire blasting toward the lens, thruster-wash streaking.\nCUT 2 (~5s, real-time weave): slow tracking shot following the pilot weaving through falling molten wreckage, deep focus holding the battered suit plating in foreground AND the colossal warship firing energy beams huge in the background at once, embers and ash streaking.\nCUT 3 (~3s, rack-focus): the camera rack-focuses from a rippling shield-flare to the pilot's tense face inside the glowing helmet, micro-detail on the cracked visor and skin razor-sharp.\nCUT 4 (~4s, slow-motion payoff): a colossal beam detonates a chunk of the warship, the pilot rocketing clear as the camera cranes back to reveal the immense burning fleet in deep layered scale spectacle. Hold. Hard cut to black.\n\nPHYSICS\nThe dodge carries real G-force inertia; debris falls with mass and tumbles; the shield ripples and distorts on impact; the detonation throws molten wreckage with drag; thruster-wash streaks with velocity. The fight stays in the same airspace — no ground transition, no scene change.\n\nLIGHTING\nCold cyan exosuit key, blinding orange explosion fill, electrical-blue arcs, volumetric beam-smoke; WB cool-vs-warm. No flat light, no clean color.\n\nPOSITIVE LOCKS\nSAME pilot, SAME warship, SAME sky every cut. CRITICAL: the warship firing in CUT 1 is the exact one that detonates in CUT 4 — hold its design and glowing cores. The battle STAYS in the airspace — the pilot dodges, the shield flares, the warship is hit, but the action NEVER changes location. Space-indigo dominant; the cyan-lit pilot and fiery explosions are the saturated subjects.\n\nTotal: 15s / 4 cuts / 16:9\n\nSEED: 9043"
  },
  {
    "slug": "bride-hypersonic-nebula-flight",
    "category": "cinematic",
    "title": "Bride hypersonic nebula flight",
    "description": "A continuous one-take — a bride tears through a teal-and-gold nebula at hypersonic speed wrapped in a shifting iridescent slipstream, the camera orbiting her before she rockets toward a distant blue planet. Bring two references: the bride and the nebula.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "bride",
      "hypersonic",
      "nebula",
      "flight",
      "continuous",
      "take",
      "tears",
      "through",
      "teal"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nStyle: photorealistic cinematic, blockbuster sci-fi realism — documentary-grade naturalism, fine 35mm grain, real anamorphic rendering, oval bokeh, restrained filmic contrast, heavy true photographic motion blur on fast elements. Grounded, authentic skin and fabric over glossy CG sheen; natural imperfection and asymmetry throughout.\nLighting: deep-space darkness as base; the nebula itself is the key — soft teal-cyan glow from camera-left modeling her face, a warm amber dust-lane bounce from camera-right, a faint magenta accent rimming her hair, shifting iridescent self-light flowing along the supersonic slipstream. Her eyes stay natural and matte, lit only by the ambient nebula with faint real moisture, no glow. WB 6500K teal key against 3800K amber fill.\nColor: deep black space, teal-cyan nebula glow on skin and silk, warm amber-gold dust lanes, one muted crimson nebula patch, white silk gown, the distant planet a cool blue crescent; the slipstream shimmers with shifting iridescent teal-magenta-gold sheen that changes moment to moment. Saturated only in the nebula light and the iridescent stream, deep clean blacks everywhere else.\nCamera: real anamorphic wide, shallow tactile depth on her face easing to deep focus on the planet, fine particulate haze, horizontal flares where the slipstream catches light, fine high-frequency handheld buffeting from the shockwave throughout.\nSkin/Material: pore-level realism on @Image1's face — vellus hair, fine pores, capillary flush at the cheeks, a faint sheen of effort across the brow, natural matte eyes with only real moisture and no glow, micro-tension in the brow and set jaw reading concentration edged with worry. Her hair keeps its natural length from the reference, swept hard back and lashing in the rush with individual strands whipping, never stretched into an unnatural ribbon. Her white silk gown shows individual fiber weave, pressed hard flat against her body by the rush, the trailing hem and straps snapping violently behind her.\nPhysics: she flies at hypersonic speed, many times the speed of sound; around her forms a supersonic slipstream — thin flowing sheets of compressed luminous vapor and dust that continuously form, tear, and reassemble, shimmering with shifting iridescence, streaming over her body and trailing off behind, an ever-changing flow rather than a closed bubble; cosmic dust from @Image2 rips in and stretches into long luminous streak-lines, shearing through the slipstream; her hair and gown are pinned back, vibrating in the rush; everything carries extreme velocity, hard inertia and heavy motion blur.\n\nSCENE CONTEXT\nThe bride @Image1 tears through the deep-space nebula @Image2 at hypersonic speed, well above the speed of sound, wrapped in a constantly shifting iridescent supersonic slipstream, cosmic dust ripping past as long light-streaks. The camera holds on her face and quickly orbits her, revealing the flowing stream and the streaking dust trail; then she explosively accelerates, rocketing toward a distant blue planet within @Image2. Her expression is concentrated and faintly worried.\n\nACTIVE REFERENCES\n@Image1: the bride — early thirties, brown wavy hair at its natural reference length, calm strong features, fine natural skin, in a white silk floor-length slip gown with thin straps and a scoop neck. Her face and hair length are identical to the reference, 100% consistent. Expression concentrated, brow faintly tense, a trace of worry, eyes natural and matte.\n@Image2: the space environment — deep black space with a teal-cyan and warm amber nebula, fine star dust, faint magenta and crimson nebula patches, a distant cool crescent planet. The cosmos matches this reference, 100% consistent.\n\nLOCATION MAP\nForeground: the bride @Image1, body angled hard forward in flight, the iridescent slipstream flowing and shifting over her front, dust ripping past the lens as streaks. Midground: the constantly changing flowing stream wrapping and trailing off her, her hair lashing back, lit dust from @Image2 stretching into long lines through the flow. Background: the nebula @Image2 with streaking star fields, a faint crimson patch, and far off a small cool blue planet she races toward. Nebula haze builds front to back. Camera close on her face, nebula key from camera-left.\n\nFORMAT MODE\nOne continuous shot, the camera holds a single unbroken take throughout. The orbit, the slipstream, and her explosive surge toward the planet all play as one live take.\n\nOPTICS\nA single roving frame that breathes: opens MCU at 29° on @Image1's face, eases to 47° as it orbits her and the flowing slipstream and streaking trail fill frame, then snaps to 84° wide as she rockets away toward the planet within @Image2 so the scale of space reads. One continuous lens, each focal length held steady through its segment.\n\nCAMERA\nOpens close on @Image1's face as she streaks forward, then makes a fast 180° orbit around her at 28 km/h, whipping past the shifting iridescent slipstream and the long streaking dust trail behind her, fine high-frequency buffeting shaking the frame from the shockwave. As the orbit reaches her front, she explosively accelerates and the camera is left behind, snapping to a wide as she rockets toward the distant planet, dust tearing past as light-lines. Focus holds her face sharp through the orbit, then deep focus carries her and the planet as she streaks off.\n\nACTION\nCamera: a fast tight orbit around @Image1 with constant fine shake, then a hard release as she outruns the frame. Subject: the bride tears forward at hypersonic speed, her hair at natural length swept hard back and lashing, individual strands whipping; the white silk gown flattened against her with the hem and straps snapping in her wake. Around her the supersonic slipstream flows and shifts continuously — thin iridescent sheets of vapor and dust forming, tearing and reassembling, streaming over her and off into the trail, the colors shimmering and changing throughout; cosmic dust from @Image2 rips in, stretches into long streaks of light, and shears through the flow. Her eyes stay fixed forward, natural and matte, brow tense with concentration and worry. As the camera comes around to her front, she explosively surges — the slipstream flaring brighter and faster at its leading edge — and rockets away toward the distant blue planet, shrinking fast into the nebula as dust screams past in streaks.\n\nPHYSICS\nShe moves at hypersonic velocity; the slipstream is a living, ever-changing flow — thin compressed sheets of luminous vapor and dust that continuously form, shear, tear and reassemble over her body and trail off behind, brightest and fastest-shifting at the leading edge, with shimmering iridescence that changes moment to moment, never settling into a closed bubble. Cosmic dust from @Image2 rips in along her vector, stretches into long luminous streak-lines from the extreme velocity, and shears through the flow like fluid over a hypersonic nose. Her hair stays its natural length, pinned back and lashing with individual strand motion; her gown is pinned dead straight back, fluttering at the trailing edges, with heavy motion blur on the fastest elements. Her body carries hard forward inertia; the explosive final acceleration reads as a sudden violent leap in speed; the camera buffets with fine high-frequency shake throughout.\n\nLIGHTING\nThe nebula @Image2 is the key light — soft teal-cyan from camera-left modeling @Image1's face, warm amber dust-lane bounce from camera-right, faint magenta rim on her hair, deep space-black fill. The supersonic slipstream carries shifting iridescent self-light flowing along its sheets, flaring brighter at the leading edge as she accelerates; streaking dust adds fast-moving speculars. Her eyes stay natural and matte with faint real moisture, no glow.\n\nCOLOR\nBlockbuster space grade through material and light: white silk and skin washed in teal-cyan with warm amber fill, deep clean black space, glowing gold dust streaks, one crimson nebula accent, the distant planet a cool blue crescent, the slipstream shimmering with shifting teal-magenta-gold iridescence. Saturated in the nebula glow and the flowing stream, deep blacks elsewhere, filmic, gritty and real.\n\nAUDIO\nA deep enveloping space rumble and hard rising sub-bass as she accelerates; a sharp tonal crack and shimmer as the slipstream flares; the fast hiss and roar of dust screaming past; a violent whoosh-and-drop as she explosively surges toward the planet, settling into a vast quiet drone on the final frame.\n\nPOSITIVE LOCKS\nThe bride @Image1 stays identical to the reference — same face, brown wavy hair at its natural reference length, white silk slip gown — her expression concentrated and faintly worried, her eyes natural and matte with no glow. Her hair stays a natural length, swept back and lashing, never an unnatural long ribbon. The space environment @Image2 holds its teal-and-gold nebula, dust and distant blue planet. The barrier around her is a supersonic iridescent slipstream — thin flowing sheets of vapor and dust constantly forming, tearing and reassembling, shimmering and shifting, never a closed bubble. She reads as moving at extreme hypersonic speed — dust ripping past as long light-streaks, hair and gown pinned hard back, heavy motion blur. The camera orbits fast with fine constant shake, then she explosively surges toward the distant planet. The look stays photorealistic, documentary-real and gritty — anamorphic, fine grain, teal-and-gold nebula light, deep blacks. One continuous shot, the camera holds a single unbroken live take from @Image1's orbit through her explosive surge toward the planet within @Image2.\n\nSEED: 5204"
  },
  {
    "slug": "playground-bear-robot-slide",
    "category": "cinematic",
    "title": "Playground bear & robot slide (animated)",
    "description": "A 15-second Pixar-style 3D-animated montage — a big fuzzy green bear coaxes a nervous little yellow robot down a tall playground slide across 6 shots with dialogue, ending in a happy tumble. No reference image needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "cinematic",
      "playground",
      "bear",
      "robot",
      "slide",
      "animated",
      "pixar",
      "montage",
      "fuzzy",
      "green"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nmontage, multi-shot 3D animated feature film, Don't use one camera angle or single cut, vibrant glossy CGI render, Pixar-quality stylized animation, expressive cartoon character performance, subsurface-scattered fur, soft cinematic lighting, sharp focus, high detail texture, depth of field mastery, warm sunny daylight, soft pastel playground palette\n\nIn a sunny stylized playground full of pastel mushroom-houses, a colorful slide and leafy trees under a bright blue sky, a big chubby green fuzzy bear in a green t-shirt reading \"Higgs\" crouches beside a small rounded yellow retro robot with a single round eye-lens and a thin antenna topped by a little gold ball. The look is warm Pixar-quality stylized 3D animation — soft fur, glossy surfaces, playful expressive character performance, shallow depth of field, gentle golden daylight.\n\nShot 1: Medium shot with a smooth playful push-in, the green bear crouches warmly beside the little yellow robot at the foot of a tall colorful slide and gives him a gentle reassuring pat. Beaming, he says: \"Come on, little buddy — you've got this!\"\n\nShot 2: Close-up, the little yellow robot's round eye-lens widens and its antenna ball wobbles nervously as it cranes up at the towering slide. In a small wavering beep of a voice it says: \"B-but it's so high...\"\n\nShot 3: Wide low-angle looking up the slide, the bear gently lifts the little robot to the very top where it peeks over the edge, the sunny pastel playground spread out far below. The bear calls up cheerfully: \"I've got you. Ready? Three... two...\"\n\nShot 4: Tracking shot racing alongside, the little robot zips down the curving slide with a delighted whirring squeal, antenna flapping wildly and tiny arms flung in the air, sunlight flaring off its glossy yellow shell.\n\nShot 5: Medium shot, the robot launches off the end of the slide and sails through the air in a little arc before landing with a soft poof straight into the big bear's outstretched fuzzy arms, both tumbling back onto the soft grass in a happy heap.\n\nShot 6: Close-up two-shot, the bear and the little robot lie giggling in a pile on the grass, the robot's antenna spinning happily as its eye-lens sparkles. Bursting with joy it beeps: \"Again! Let's go again!\"\n\nTotal: 15s / 6 shots / 16:9\n\nSEED: 8876"
  },
  {
    "slug": "concert-hall-drummer-performance",
    "category": "performance",
    "title": "Concert-hall drummer performance",
    "description": "A ~10s static-camera performance clip — a tattooed drummer plays a modern kit with intense, perfectly-timed energy in a glowing-blue modern concert hall, frozen-motion sports-action aesthetic. Bring your avatar as the performer.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "10",
    "match": [
      "performance",
      "concert",
      "hall",
      "drummer",
      "performance",
      "static",
      "camera",
      "tattooed",
      "plays",
      "modern"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 10] | [RESOLUTION: 1080p]\n\nStatic camera. A tattooed female drummer (@Image1) with long dark hair plays a modern drum kit with intense, super-realistic energy to a 120 bpm rock track, striking the cymbals and snare with rhythmic precision. The modern concert hall features sweeping architectural lines and cool, glowing blue acoustic paneling, while atmospheric lighting reflects off the polished dark drum shells and chrome hardware. Her long dark hair shifts dynamically with every aggressive, perfectly timed beat.\nThe scene is inspired by the highly staged and stylized scenes of Alex Prager — dramatic, theatrical compositions — combined with the style of Andreas Gursky, whose large-format architecture photos blur the line between reality and abstraction, capturing vastness and intricate detail. To emphasize the intensity, it uses a realistic sports-action aesthetic with a high shutter speed to freeze dynamic motion while maintaining clarity. Shot with a RED V-Raptor + Hawk V-Lite anamorphic 50mm at f/4, ISO 400, sharp, anamorphic.\nIdentity lock: keep @Image1's face and look identical in every frame. No subtitles, no text overlays, no watermark.\n\nSEED: 4820"
  },
  {
    "slug": "cyberpunk-tunnel-neon-mv",
    "category": "performance",
    "title": "Cyberpunk neon-tunnel MV",
    "description": "A 15s cyberpunk music-video — a performer in a glossy black neon tunnel (cyan trapezoid ceiling, magenta wall columns) across 7 anamorphic shots with dolly-ins, orbits and a crane-up. Bring your character + the tunnel environment.",
    "mode": "reference-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "performance",
      "cyberpunk",
      "neon",
      "tunnel",
      "music",
      "performer",
      "glossy",
      "black",
      "cyan",
      "trapezoid"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\n[S1 - CINEMATIC INFRASTRUCTURE]\nCamera: ARRI Alexa LF, anamorphic 35mm, T1.8, 2.39:1 capture, oval bokeh, cyan-magenta horizontal lens flares.\nLight: dual-source neon strip lighting — cyan overhead trapezoid frame + magenta vertical wall columns, hard-edge shadows, glossy floor bounce, no fill.\nGrade: deep black base, desaturated midtones, saturated cyan and magenta neon, high-contrast cyberpunk finish.\nTexture: wet-look epoxy black tile floor with neon reflection pools, brushed dark metal wall panels, visible condensation mist drifting at knee height.\n[S2 - ENVIRONMENT]\n@Image2 environment lock — dark futuristic rectangular tunnel corridor. Ceiling-mounted cyan trapezoid neon frame receding toward the vanishing point. Magenta vertical neon columns lining both walls symmetrically. Glossy black reflective floor mirroring all light sources. Metallic structural ribs visible between neon panels. Thin cinematic haze drifting through mid-air. Low sub-frequency hum, distant electrical resonance.\n[S3 - SUBJECT]\nThe performer (@Image1) — character design lock. Dark crimson-toned long wavy hair with blunt fringe bangs. White leather cropped moto jacket with silver eyelet hardware and chain details. White studded micro-skirt with chain hardware. White platform lace-up knee-high boots. Silver chain neckline. Shoulders back, chin level, weight centered, gaze locked to lens.\n[S5 - SHOT SEQUENCE]\nShot 1 [0-3s]: Wide 24mm hero frame — performer centered on the tunnel symmetry axis, singing from the first frame, slow steadicam dolly-in, cyan neon reflections stretching across the floor toward the lens, magenta rim light wrapping the jacket edges, light haze drifting through frame.\nShot 2 [3-5s]: Fast alternating medium close-ups — tight 50mm on the face, push-in on the white leather jacket hardware, quick orbit arc left, snap back to frontal — neon colors sweeping across the silver chain detail and cropped jacket surface, rapid MV rhythm cuts.\nShot 3 [5-7s]: Low-angle 18mm tracking shot circling the figure — camera sweeps 180° at boot height, platform soles and knee-high laces filling the lower frame, arm lines extending sharp on the choreography beat, hair displacement on the pivot, glossy floor reflection doubling the figure, the glowing tunnel receding symmetrically behind.\nShot 4 [7-9s]: Side-angle 40mm tracking shot moving parallel — camera glides left-to-right while the figure delivers synchronized choreography, then whip-pan cut to a frontal rush-in as the figure pivots toward the lens, silver chains catching a cyan flash.\nShot 5 [9-11s]: Wide 24mm with a slow crane-up — frame rises from mid-body to an overhead slight high-angle, revealing the full tunnel depth, neon columns receding to the vanishing point, cinematic haze thickening in the background, the figure silhouetted against the magenta corridor glow, structural metallic ribs visible.\nShot 6 [11-13s]: Rapid macro sequence — extreme close-up on the silver chain detail, jawline with cyan rim light, a shoulder hit on the beat, hand choreography with gloved fingers extending, glossy white jacket fabric highlight — cut to a medium 50mm.\nShot 7 [13-15s]: Final sequence — figure centered, fast alternating frontal/side cuts on each beat, high-speed dolly rush-in on 24mm, neon columns strobing in the background, the figure stops center-frame with arms lowered and chin level, full tunnel symmetry behind, magenta and cyan reflections pooling on the floor around the platform boots.\n[S6 - FINAL FRAME]\nCenter-frame medium-wide — performer stationary on the tunnel axis, neon columns receding symmetrically behind, dual cyan-magenta reflection pools on the glossy floor, anamorphic lens flare crossing horizontally at eye level.\nIdentity lock: keep @Image1's face and outfit identical throughout; keep the tunnel environment exactly @Image2. No subtitles, no text overlays, no watermark.\n\nSEED: 7395"
  },
  {
    "slug": "bridal-saree-riverside-film",
    "category": "fashion",
    "title": "Bridal saree riverside film",
    "description": "A cinematic 15s multishot bridal fashion film beside a misty riverside — extreme close-ups of jewelry and eyes, a white horse, and slow regal portraits in a muted sage-ivory-gold palette. Bring your avatar (identity locked across every shot).",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "fashion",
      "bridal",
      "saree",
      "riverside",
      "film",
      "cinematic",
      "multishot",
      "fashion",
      "beside",
      "misty"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA cinematic 15-second multishot bridal fashion film set beside a misty riverside with tall trees in the background and soft overcast light. The model (@Image1) is a young woman with curly dark hair pinned up, wearing an intricate sage green and gold floral embroidered saree with pearl shoulder draping. She is adorned with a layered gold maang tikka, nath chain jewelry connecting her hand to her nose ring, and long drop earrings. A dappled white horse with a dark leather bridle stands beside her.\nShot 1 (0–2s): Extreme close-up of the model's eyes and nose, shallow depth of field, soft bokeh. Camera slowly drifts downward. Hazy mist in the background. The gold nath chain glints in diffused light.\nShot 2 (2–4s): Extreme macro close-up of the white horse's dark eye, speckled coat visible around the eye. Slow push-in. Very shallow focus, painterly blur on the edges.\nShot 3 (4–6s): Whip-pan motion-blur shot of the model's face turning slightly, golden earrings swinging mid-motion, catching light in radial streaks. Cinematic lens blur. Film-grain texture.\nShot 4 (6–9s): Medium shot of the model's hands delicately resting on the horse's neck, fingers adorned with gold rings and haathphool jewelry. Pale sage saree fabric and embroidery fill the lower frame. Slow gentle camera tilt upward.\nShot 5 (9–12s): Portrait shot of the model standing tall facing camera, both hands lifting and adjusting her maang tikka headpiece, gold fringe draping across her forehead. Misty riverside in the background. Slow zoom-in. Regal, composed expression.\nShot 6 (12–15s): Abstract close-up of the embroidered saree fabric and pearl detailing, camera slowly drifting across the textile surface. Soft light catches the gold threadwork and sequins. Fades gently to a muted sage tone.\nOverall mood: editorial luxury bridal fashion film. Muted sage, ivory, and gold color palette. Soft natural overcast light. Film grain. Slow cinematic camera movements. No dialogue or text on screen.\nIdentity lock: keep @Image1's face identical across every shot — the same woman in every frame.\n\nSEED: 2604"
  },
  {
    "slug": "storybook-boy-ant-hill",
    "category": "fashion",
    "title": "Storybook boy & ant hill (illustrated)",
    "description": "A 15s vertical Beatrix-Potter-style watercolor storybook clip — a small boy delightedly pokes an ant hill in a sun-dappled summer garden, ants streaming over his bare foot as he bursts into laughter. No reference needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "9:16",
    "duration": "15",
    "match": [
      "fashion",
      "storybook",
      "hill",
      "illustrated",
      "vertical",
      "beatrix",
      "potter",
      "watercolor",
      "small",
      "delightedly"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 9:16] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nSubject: A small rosy-cheeked boy, around 5 years old, wearing a cream linen shirt with tiny suspenders and rolled-up trousers, bare feet, crouching low to the ground with wide curious eyes, gently poking a large domed ant hill with a short twig.\nEnvironment: A sun-dappled summer garden, overgrown with clover and dandelions, soft afternoon light filtering through oak leaves above, warm golden-green shadows on mossy soil, a wooden garden fence blurred softly in the background.\nAction: [00–05s] The boy taps the ant hill slowly with his twig, leaning closer, nose nearly touching the mound. Tiny ants begin streaming out in winding trails around his fingers. [05–10s] The ants swarm upward in spiraling columns — the boy's eyes widen with delight, mouth dropping open in a silent gasp, the twig falling from his hand. He sits back on his heels, arms raised in surprise. [10–15s] A long column of ants marches purposefully across his bare foot. He wiggles his toes and bursts into breathless laughter, shoulders shaking, hands pressed to his cheeks.\nCamera: [00–05s] Slow low-angle push-in from wide to medium close-up, ground-level perspective, eye-level with the ant hill. [05–10s] Gentle upward tilt following the boy's surprised reaction, soft rack focus from the ants to his face. [10–15s] Close-up of his foot, then a quick pull-back to full body — he's laughing, camera holds steady with a slight warm sway.\nStyle: Beatrix Potter children's-book illustration — soft watercolor washes, gentle ink linework, warm earthy ochres and mossy greens, cream paper texture overlay, dappled light painted in loose impressionistic strokes, hand-crafted storybook aesthetic.\nAudio: soft summer birdsong, distant bees humming, gentle rustling leaves, light twig-tapping sound, a child's surprised gasp, warm delighted laughter, tiny scurrying insect sounds.\nNegative: no text overlay, no watermarks, no extra fingers, no deformed hands, no adult figures, no harsh shadows, no modern objects; maintain consistent character and ant scale throughout.\n\nSEED: 5137"
  },
  {
    "slug": "jungle-baby-monkey-rescue",
    "category": "fashion",
    "title": "Jungle baby & monkey rescue",
    "description": "A 15s ultra-fast 35mm cinematic montage — across 22 tight handheld shots a brave little monkey rescues a curious baby from a fall, a snake, and a slippery stream in a lush tropical forest, ending on a tender bond. No reference needed (text-to-video).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "15",
    "match": [
      "fashion",
      "jungle",
      "baby",
      "monkey",
      "rescue",
      "ultra",
      "fast",
      "35mm",
      "cinematic",
      "montage"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/text-to-video]\n[ASPECT: 16:9] | [DURATION: 15] | [RESOLUTION: 1080p]\n\nA sequence of ultra-fast cinematic shots set in a lush tropical forest, captured on a 35mm lens, using tight close-ups to medium-close framing only, no wide shots, aggressive handheld motion, whip pans, snap zooms, immersive proximity, physically accurate motion and grounded interaction, rendered in high-end 3D cinematic style, natural skin tones, soft warm lighting balanced with green jungle tones (not overly yellow), subtle film grain, soft highlight bloom, volumetric light rays passing through dense foliage, emotional visual storytelling, no dialogue.\n--- EVENT 1: FALL / SLIP (HIGH HOOK) ---\n(1) extreme close-up of baby girl's small bare foot pressing into soft damp soil, dirt slightly collapsing and shifting near the edge of a small forest drop, particles falling downward, subtle camera shake;\n(2) tight handheld whip pan revealing the baby girl crawling forward curiously toward the unstable edge, hands pressing into loose soil and roots, shallow depth of field isolating her movement;\n(3) extreme close-up of her hand losing grip as the soil breaks apart, dirt and pebbles falling into the drop, micro slow-motion fragments emphasizing danger;\n(4) snap zoom to her face — eyes widening, lips parting, confusion turning into fear, soft filtered light hitting her cheeks;\n(5) aggressive whip pan upward — a small monkey suddenly drops into frame from above, fast motion blur, branches shaking violently;\n(6) extreme close-up impact — monkey grabs the baby's cloth firmly, fabric stretching under tension, dirt particles floating mid-air;\n(7) macro detail — monkey pulling with effort, baby's body sliding slightly backward, friction with soil visible, leaves sticking to skin;\n(8) tight handheld tracking — baby pulled safely back onto stable ground, movement stabilizing slightly as tension releases;\n--- EVENT 2: SNAKE THREAT (TENSION ESCALATION) ---\n(9) whip pan to a new close-up — a small snake slithering slowly through leaves toward the baby's hand, subtle hissing sound implied, shallow depth of field;\n(10) tight close-up of baby reaching out curiously toward the snake, fingers extended, unaware of danger;\n(11) sudden fast motion — monkey jumps into frame from the side, aggressive movement, camera struggles to follow;\n(12) extreme close-up — monkey slaps the ground and pushes the snake away with quick, sharp motion, leaves scattering, snake recoiling rapidly;\n(13) tight shot — baby startled, pulling her hand back slightly, blinking, breathing uneven;\n--- EVENT 3: WATER / SLIP (FLOW + FINAL SAVE) ---\n(14) whip pan to ground level — baby crawling near a small flowing stream, water shimmering with soft reflections, rocks wet and slippery;\n(15) extreme close-up — baby's hand slipping on wet stone, water splashing slightly, loss of balance begins;\n(16) medium-tight handheld tracking — baby sliding toward the edge of the shallow stream, body tilting forward;\n(17) fast entry — monkey grabs her arm just before she falls into the water, strong physical contact, slight splash;\n(18) macro close-up — monkey pulling her back, water droplets on skin, dirt mixing with moisture, realistic texture;\n(19) tension release — both characters on safe ground, baby sitting unsteadily, breathing soft, blinking;\n--- FINAL EMOTIONAL BEAT ---\n(20) alternating tight close-ups — baby and monkey looking at each other, monkey tilting head gently, protective expression;\n(21) extreme close-up — baby slowly reaching out and touching the monkey's fur, fingers sinking slightly into soft texture;\n(22) final cinematic slow push-in — both characters framed together in soft jungle light, floating particles, balanced green-warm grading, peaceful atmosphere replacing tension, no dialogue, cinematic finish.\n\nSEED: 8156"
  },
  {
    "slug": "static-night-lamp-grass",
    "category": "fashion",
    "title": "Lonely night lamp (living still)",
    "description": "A \"living still\" — a solitary figure under a street lamp on a dark night hillside overlooking a distant city stays perfectly motionless while only the grass sways in the wind. Melancholic, locked-camera mood. Bring your source still (image-to-video; composition preserved exactly).",
    "mode": "text-to-video",
    "aspect": "16:9",
    "duration": "10",
    "match": [
      "fashion",
      "lonely",
      "night",
      "lamp",
      "living",
      "still",
      "solitary",
      "figure",
      "under",
      "street"
    ],
    "prompt": "[ENGINE: bytedance/seedance/v1/pro/image-to-video]\n[ASPECT: 16:9] | [DURATION: 10] | [RESOLUTION: 1080p]\n\n@Image1 is the source still and the first frame — animate it in place, preserving its exact composition.\nStatic locked camera shot of a solitary person sitting beneath a tall street lamp on a dark grassy hillside overlooking a distant city at night. The seated person remains completely motionless, with no body movement, no head movement, no hand movement, and no clothing flutter. The street lamp stays steady and constant, with no flicker. Only the surrounding grass moves in the wind, swaying visibly and continuously in soft, layered waves across the illuminated ground and darker foreground. The grass motion must be clearly readable, natural, and sustained throughout the shot, creating a lonely and melancholic atmosphere. The distant city lights remain softly blurred and stable. Preserve the original composition exactly: the lamp post, person, hillside shape, skyline, city bokeh, and framing must remain unchanged. Emotional cinematic night mood, quiet isolation, highly realistic wind-driven grass motion, subtle atmospheric depth, delicate detail, 4K quality. No camera movement, no pan, no tilt, no zoom, no shake. No color shift, no white balance change, no exposure flicker, no brightness pulsing, no saturation change. Keep the original dark tones, warm lamp glow, and night lighting exactly the same. No object distortion, no extra elements, no disappearing objects, no morphing.\n\nSEED: 9627"
  },
  {
    "slug": "hand-soap-product-showcase",
    "category": "fashion",
    "title": "Hand soap product showcase",
    "description": "A 9s warm sensory product showcase — an amber hand-soap bottle cradled in manicured hands, a pump dispense, foamy lather over the glass, ending on a marble hero shot. Luxurious skincare-ad style. Bring your product.",
    "mode": "reference-to-video",
    "aspect": "9:16",
    "duration": "9",
    "match": [
      "fashion",
      "hand",
      "soap",
      "product",
      "showcase",
      "warm",
      "sensory",
      "amber",
      "bottle",
      "cradled"
    ],
    "prompt": "[ENGINE: bytedance/seedance-2.0/reference-to-video]\n[ASPECT: 9:16] | [DURATION: 9] | [RESOLUTION: 1080p]\n\nWarm 9-second sensory product showcase of the hand soap (@Image1). Opens with a centered shot of the amber hand-soap bottle held up against a warm honey-toned backdrop, two manicured hands cradling the base. Cut to a close-up of one hand pressing the black pump, a clear droplet of soap dispensing onto the open palm below. Cut to both hands lathering up around the bottle, white foam bubbling up over their fingers and dripping down the amber glass. End on a static hero shot of the bottle on a marble surface, soft foam cascading down the sides, \"HAND SOAP — Pure Hydration, Pure Softness\" label centered and crisp.\nStyle: luxurious skincare ad, warm amber lighting, golden glow backdrop, macro detail on bubbles and foam, smooth slow motion, 24fps, 9:16.\nIdentity lock: the bottle stays exactly @Image1 throughout — same shape, amber glass, black pump and label.\n\nSEED: 3471"
  }
];

/** Compact index (no full prompts) for an LLM matcher prompt. */
export function videoTemplateIndex(): string {
  return VIDEO_TEMPLATES.map((t) => `- ${t.slug} [${t.category}/${t.mode}] — ${t.title}: ${t.description}`).join("\n");
}

export function getVideoTemplate(slug: string): VideoTemplate | undefined {
  return VIDEO_TEMPLATES.find((t) => t.slug === slug);
}

/** Keyword fallback matcher — best-scoring template or null if nothing is close. */
export function keywordMatchVideoTemplate(brief: string): VideoTemplate | null {
  const b = brief.toLowerCase();
  let best: VideoTemplate | null = null;
  let bestScore = 0;
  for (const t of VIDEO_TEMPLATES) {
    let s = 0;
    for (const k of t.match) if (k && b.includes(k)) s += 2;
    if (b.includes(t.category)) s += 1;
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return bestScore >= 2 ? best : null;
}
