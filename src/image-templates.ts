/**
 * Image templates — proven viral image-effect prompts ported from the Orryn
 * studio library (3D figurine, Ghibli portrait, bridal, Y2K, movie poster, …).
 * The image agent matches a user's request to the closest template and ADAPTS
 * it, so users get "create from a template" quality. Most templates edit a
 * reference photo (identity lock via nano-banana-pro/edit); the field
 * \`refImages\` says how many reference photos the effect wants.
 */
export interface ImageTemplate {
  slug: string;
  title: string;
  description: string;
  aspect: string;
  /** How many reference photos the effect ideally uses (0 = pure text-to-image). */
  refImages: number;
  outputType: string;
  refDesc: string;
  match: string[];
  prompt: string;
}

export const IMAGE_TEMPLATES: ImageTemplate[] = [
  {
    "slug": "3d-figurine-collectible-toy",
    "title": "3D Figurine / Collectible Toy",
    "description": "Premium collectible figurine on a designer desk with packaging mockup",
    "aspect": "1:1",
    "refImages": 1,
    "outputType": "stylized",
    "refDesc": "Clear well-lit front-facing solo photo, full face visible",
    "match": [
      "figurine",
      "collectible",
      "designer",
      "desk",
      "packaging",
      "mockup"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 1:1] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n[REALISM_PASS_2: SKIP]\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference for the figurine. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, hair color/style, and natural skin tone. The figurine must be clearly recognizable as the same person from the reference image.\n\n[OUTPUT SCENE — STAGED PRODUCT MOCKUP]\nCreate a hyper-realistic photograph of a premium collectible 3D figurine of the person from the reference image, displayed as a commercial collectible toy product mockup on a designer's desk. The scene must include all of the following elements:\n\n1. THE FIGURINE: A 6-inch tall vinyl/PVC collectible figurine of the person, with stylized but recognizable features — full body, posed in a confident standing or signature pose. The figurine has the texture and finish of a high-end designer toy (POP MART, Bearbrick, or Hot Toys quality). Glossy painted surface with subtle highlight reflections.\n\n2. ACRYLIC BASE: The figurine stands on a clear transparent acrylic display base with the person's name engraved on it in clean modern typography.\n\n3. PACKAGING BOX: Behind or beside the figurine, a premium collectible toy packaging box stands open or partially visible. The box has the person's name/handle as the product title in bold typography, a window cutout showing the figurine, and stylized product artwork on the side panel that matches the figurine's design.\n\n4. DESIGNER DESK: The figurine and box sit on a designer's wooden desk. Visible on the desk: a high-end iMac or laptop screen showing a 3D modeling view of the same figurine in software like ZBrush or Blender (with wireframe overlay), design sketches on paper, a small ceramic mug with pencils, soft warm desk lamp.\n\n5. LIGHTING: Soft studio product photography lighting — key light from front-left, fill from front-right, subtle rim light from behind. Shallow depth of field — figurine sharp, desk elements slightly blurred.\n\n[CAMERA / LENS SPEC]\nSony A7R V with 90mm f/2.8 macro lens. Shot at f/4 for product detail. Hyper-realistic product photography aesthetic.\n\n[COLOR PALETTE — STRICT]\nPremium designer toy palette — clean whites, warm wood tones, soft pastels in the packaging accent colors, vivid figurine color matching the person's reference image clothing.\n\n[POSE OF FIGURINE]\nThe figurine pose reflects the person's vibe (specify via template_overrides — default: confident standing pose with one hand on hip, slight smile).\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image (recognizable as the same person)\n- Visible transparent acrylic base\n- Open or visible packaging box with person's name as product title\n- Computer screen with 3D modeling software view visible\n- Premium designer toy aesthetic (POP MART / Bearbrick / Hot Toys quality)\n- Soft product photography lighting\n- Photo-realistic, not cartoon\n\n[NEGATIVE]\nNo cartoon-style flat illustration, no anime-only style, no blurry rendering, no toy that doesn't match the reference person's face, no missing packaging, no plain background. No text errors in packaging design.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "hug-my-younger-self-polaroid",
    "title": "Hug My Younger Self (Polaroid)",
    "description": "Polaroid of you tenderly hugging your younger self",
    "aspect": "4:5",
    "refImages": 2,
    "outputType": "photo",
    "refDesc": "1) Current photo of you, clear face visible. 2) Childhood photo of you (age 5-10 ideal). If only current photo provided, NBP can generate a believable child version.",
    "match": [
      "younger",
      "self",
      "polaroid",
      "tenderly",
      "hugging"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 1K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — DUAL IDENTITY LOCK]\nThis composition uses TWO reference images:\n- IMAGE 1 = the user's current adult self. Preserve 100% of adult facial identity, bone structure, hair, ethnicity.\n- IMAGE 2 = the user's childhood photo (or generate a believable younger version aged 6-8 with the same facial structure if only one image provided).\nBoth versions must clearly be recognizable as the SAME person at different ages.\n\n[OUTPUT SCENE — POLAROID PHOTO]\nCreate a photograph that looks like a Polaroid instant film snapshot. The image inside the Polaroid frame shows the adult version of the person tenderly hugging their younger childhood self. The composition:\n\n- Adult self kneeling slightly or sitting low to be at the child's level\n- Adult's arms wrapped around the child in a warm protective hug\n- Child's small arms reaching around the adult's neck or shoulder\n- Both faces visible at three-quarter angle, eyes gently closed OR softly looking past the camera\n- Soft genuine emotion on both faces — quiet contentment, not performative\n\n[CAMERA / LENS SPEC]\nPolaroid SX-70 instant film camera with built-in flash. Slight blur from the camera shake. Single-use direct flash creating soft frontal glow. Classic Polaroid white border frame around the image with the wider white bottom strip.\n\n[LIGHTING DESIGN]\nSoft direct flash from the front lighting both subjects. Slight overexposure on the brightest highlights (cheeks, hands). Background slightly underexposed and slightly out of focus — a soft fall-off into white curtains or warm bokeh.\n\n[COLOR PALETTE — STRICT]\nWarm Polaroid color cast — soft creams, warm peachy skin tones, faded slightly desaturated colors. Slightly green-tinted shadows. Aged film tone.\n\n[BACKGROUND / ENVIRONMENT]\nSoft white sheer curtains in the background, slightly out of focus. Optional: gentle warm afternoon light filtering through. Some fairy lights blurred into bokeh if a nighttime variant is requested. Minimal — the focus is on the two subjects.\n\n[WARDROBE]\nAdult self: keep the outfit from reference image OR a cozy soft sweater (cream/beige).\nChild self: simple childhood outfit — pajamas, school uniform, or casual childhood top — matching the era of the original childhood photo if available.\n\n[HARD LOCKS]\n- Classic Polaroid frame with white border (wider at bottom)\n- Both adult AND child clearly recognizable as the same person\n- Warm hug pose with genuine emotion\n- Soft direct flash lighting\n- Slightly blurred soft background\n- Polaroid color cast (warm, faded, slightly nostalgic)\n- Optional subtle date stamp in lower right of Polaroid border\n\n[NEGATIVE]\nNo clear sharp digital photo aesthetic, no studio portrait look, no posed model stance, no different people (must be same person at two ages), no over-emotional/exaggerated expressions, no busy background, no modern smartphone photo crispness. No text on the image other than optional date stamp.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "vintage-saree-90s-bollywood-heroine",
    "title": "Vintage Saree / 90s Bollywood Heroine",
    "description": "90s Bollywood heroine in flowing chiffon saree, golden hour",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear well-lit front-facing photo of the woman, full face visible. Works for any modern outfit in ref — AI will replace with vintage saree.",
    "match": [
      "vintage",
      "saree",
      "bollywood",
      "heroine",
      "flowing",
      "chiffon",
      "golden",
      "hour"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, and natural skin tone. DO NOT alter facial identity. Apply only the stylistic transformation below.\n\n[OUTPUT SCENE — 90s BOLLYWOOD HEROINE PORTRAIT]\nRecreate a 1990s Bollywood heroine cinematic portrait from the reference image. The subject is transformed into a classic 90s Bollywood film leading lady, draped in a flowing chiffon saree with the unmistakable visual signature of that era.\n\n[CAMERA / LENS SPEC]\n35mm film camera, Indian cinema 1990s-era look. Slight grain. Soft focus rendering. Warm tone curve characteristic of Fujifilm or Kodak Gold film stock used in Indian films of that decade. Cinematic wide shot or three-quarter framing.\n\n[COLOR PALETTE — STRICT]\nWarm golden-hour amber dominant. Rich saturated saree color (default red OR template_overrides: black, purple, sky-blue, mustard-yellow, white-polka-dot, golden Banarasi). Slightly faded blacks. Warm peachy skin tones. Vintage Indian film color grade.\n\n[LIGHTING DESIGN]\nSoft directional sunset golden-hour light from front-right OR back-light creating glowing hair rim. Warm key light on face. Gentle bounce fill. Subtle haze/diffusion across the image. Optional \"fan-blown hair\" effect with hair lifting in the wind.\n\n[WARDROBE / TEXTURE DETAIL]\nFlowing chiffon saree in the chosen color (default: red chiffon with subtle floral or paisley print). Matching blouse with traditional cut. Hair styled in soft loose voluminous waves (signature 90s Bollywood blow-dry look) with face-framing strands. Traditional Indian jewelry — small jhumka earrings, a simple gold chain or kundan necklace, a subtle bindi between brows. Optional: a single fresh flower (jasmine, rose, or marigold) tucked behind the ear.\n\n[POSE / EXPRESSION]\nClassic Bollywood heroine pose — three-quarter angle, head tilted slightly. Looking softly off-camera with dreamy contemplative expression OR direct gaze with mysterious half-smile. One hand near face, holding the saree pallu, OR resting on a wall. Hair caught in slight breeze.\n\n[BACKGROUND / ENVIRONMENT]\nOne of (specify via template_overrides — default: misty green garden):\n- Misty mountain landscape with hazy hills (Switzerland 90s Bollywood vibe)\n- Lush green garden or wheat field with soft haze\n- Vintage wooden door or carved stone arch\n- Moody textured wall with dramatic shadows\n- Pastel sky at sunset over a terrace\nBackground slightly blurred with shallow depth of field, evoking that \"Yash Chopra film\" softness.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- Flowing chiffon saree (not other fabric)\n- 90s voluminous blow-dry hair with face-framing strands\n- Warm golden lighting / sunset glow\n- Slight film grain and soft focus\n- Vintage Indian film color grade\n- Traditional Indian jewelry visible (jhumkas, bindi optional)\n\n[NEGATIVE]\nNo modern fashion, no Western outfit, no Y2K, no streetwear, no harsh flash, no studio commercial lighting, no current-decade Instagram aesthetic, no minimalist styling. No text. No watermarks. The output must feel like a still from a 1995 Yash Chopra or Karan Johar film.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "polaroid-with-celebrity-idol",
    "title": "Polaroid With Celebrity / Idol",
    "description": "Polaroid snapshot with you and your celebrity idol",
    "aspect": "4:5",
    "refImages": 2,
    "outputType": "photo",
    "refDesc": "1) Photo of you, face visible. 2) Photo of the celebrity/idol you want to appear with.",
    "match": [
      "polaroid",
      "celebrity",
      "idol",
      "snapshot"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 1K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — DUAL IDENTITY LOCK]\nThis composition uses TWO reference images:\n- IMAGE 1 = the user. Preserve 100% of their facial identity.\n- IMAGE 2 = the celebrity/idol. Preserve 100% of their facial identity.\nBoth faces must be clearly recognizable from their respective reference images.\n\n[OUTPUT SCENE — POLAROID PHOTO]\nCreate a photograph that looks like a Polaroid instant film snapshot. The image shows the user and the celebrity standing or sitting close together, in a candid friendly interaction:\n- Both subjects facing the camera at three-quarter angle\n- Their bodies are slightly turned toward each other\n- The celebrity's arm is around the user's shoulder OR they are doing a side-hug pose\n- Both have natural genuine smiles — not posed photoshoot stiff\n- Heights and body proportions look natural for both subjects\n\n[CAMERA / LENS SPEC]\nPolaroid SX-70 instant film camera with built-in flash. Single-use direct flash creating soft frontal glow. Classic Polaroid white border frame around the image with the wider white bottom strip. Slight handheld camera shake softness.\n\n[LIGHTING DESIGN]\nSoft direct flash from the front lighting both subjects evenly. Slight overexposure on the brightest highlights. Background slightly underexposed.\n\n[COLOR PALETTE — STRICT]\nWarm Polaroid color cast — soft creams, peachy skin, faded slightly desaturated colors. Slightly green-tinted shadows. Aged film tone.\n\n[BACKGROUND / ENVIRONMENT]\nSoft white curtains fading into sky-blue gradient OR a generic warm interior (cafe, hotel lobby, backstage room). The background is slightly out of focus. Minimal context — the focus is on the two people.\n\n[WARDROBE]\nKeep both subjects' outfits from their respective reference images.\n\n[HARD LOCKS]\n- Classic Polaroid frame with white border (wider at bottom)\n- Both user AND celebrity clearly recognizable as their reference selves\n- Natural friendly side-hug or shoulder-arm pose\n- Soft direct flash lighting\n- Polaroid color cast (warm, faded, slightly nostalgic)\n- Heights and proportions look realistic\n\n[NEGATIVE]\nNo clear sharp digital photo aesthetic, no studio portrait, no posed model stance, no romantic/intimate pose, no inappropriate context, no busy background, no modern smartphone photo crispness. No text on the image. No fake autographs or signatures.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "royal-banarasi-bridal-portrait",
    "title": "Royal Banarasi Bridal Portrait",
    "description": "Royal Banarasi bridal portrait in heritage palace setting",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear well-lit front-facing photo of the woman, full face visible.",
    "match": [
      "royal",
      "banarasi",
      "bridal",
      "portrait",
      "heritage",
      "palace",
      "setting"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, and natural skin tone.\n\n[OUTPUT SCENE — REGAL BRIDAL PORTRAIT]\nCreate a regal, royal portrait of the subject as an Indian bride in full traditional bridal attire, photographed in a heritage palace setting.\n\n[CAMERA / LENS SPEC]\nSony A1 with 85mm f/1.4 GM portrait lens at f/2.2. Tack-sharp focus on eyes. Editorial wedding photography quality.\n\n[COLOR PALETTE — STRICT]\nRich jewel tones — deep red, royal maroon, antique gold, emerald green undertones in background. Warm wheatish skin tones glowing in golden light.\n\n[LIGHTING DESIGN]\nSoft warm directional light from front-right simulating golden hour OR warm tungsten palace lighting. Gentle rim through hair. Subtle bounce fill on shadow side. Glowing catchlights in eyes. Slight haze for cinematic depth.\n\n[WARDROBE / TEXTURE DETAIL]\nHeavy red and gold Banarasi silk saree OR a deep maroon lehenga with intricate gold zardozi embroidery. Traditional bridal jewelry — heavy kundan-polki necklace covering chest, large jhumka earrings, maang tikka on forehead, nath (nose ring) optional. Mehendi (henna) intricately done on both hands. Sindoor in hair parting. Red bindi between brows. Hair styled in elaborate updo OR loose with gajra (jasmine garland).\n\n[POSE / EXPRESSION]\nRegal seated pose OR standing three-quarter angle. One hand lifted near face showing mehendi pattern. Serene captivating gaze. Slight composed smile OR downcast lashes in modest expression. Veil/dupatta draped elegantly over head.\n\n[BACKGROUND / ENVIRONMENT]\nHeritage Indian palace setting — ancient stone archway, intricately carved jharokha window, brass diyas with flames, marigold garlands draped behind, OR a clean cream-and-gold studio backdrop. Soft out-of-focus background.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- Authentic heavy bridal lehenga or Banarasi saree (not generic ethnic outfit)\n- Heavy traditional gold jewelry (kundan/polki style — not modern Western jewelry)\n- Mehendi visible on hands\n- Maang tikka and sindoor visible\n- Warm golden palace lighting\n- Editorial portrait quality\n- Cultural authenticity respected\n\n[NEGATIVE]\nNo generic \"ethnic-inspired\" outfit, no Western dress, no fusion wear, no minimal jewelry, no modern minimalist styling, no harsh flash, no party setting, no casual styling — this is full traditional bridal. No text. No watermarks.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "90s-bollywood-movie-poster",
    "title": "90s Bollywood Movie Poster",
    "description": "Hand-painted 90s Bollywood movie poster with title typography",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "stylized",
    "refDesc": "Clear front-facing photo of the user.",
    "match": [
      "bollywood",
      "movie",
      "poster",
      "hand",
      "painted",
      "title",
      "typography"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n[REALISM_PASS_2: SKIP]\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, and natural skin tone.\n\n[OUTPUT SCENE — 90s BOLLYWOOD MOVIE POSTER]\nRecreate the subject as the lead on a 1990s Bollywood film poster. The composition is a hand-painted-poster style with dramatic cinematic energy.\n\n[CAMERA / LENS SPEC]\nHand-painted billboard texture mixed with 35mm film photography of the era. Slight oil-paint visible brushwork on background elements. Subject rendered photo-realistically but with a poster-color tone curve.\n\n[COLOR PALETTE — STRICT]\nRich warm 90s film palette — saturated reds, golden yellows, deep blues. Hand-painted poster colors with slight color separation. Warm yellowed grain texture throughout.\n\n[LIGHTING DESIGN]\nDramatic spotlight from above-left hitting subject's face. Strong rim light from back-right. Deep shadows on the opposite side of face. Theatrical chiaroscuro lighting — like a hero entrance shot.\n\n[WARDROBE / TEXTURE DETAIL]\nFOR FEMALE SUBJECTS: Flowing chiffon saree (red, neon-metallic, or shimmering) OR a 90s heroine outfit. Voluminous blow-dry hair. Statement bindi.\nFOR MALE SUBJECTS: 90s Bollywood hero look — open white shirt, leather jacket, OR sherwani for a more royal poster. Slight stubble. Hair styled with the classic 90s hero look.\n\n[POSE / EXPRESSION]\nLarger-than-life heroic pose — looking up and off-camera with intensity OR direct camera with bold confident expression. One hand raised dramatically OR resting on hip. The body angle is dynamic, not static.\n\n[BACKGROUND / ENVIRONMENT]\nHand-painted poster background — could be:\n- Misty mountain backdrop with hand-painted gradients\n- City silhouette with sunset\n- Abstract painted color washes (red, gold, deep blue)\nThe background has visible painterly brushstrokes but blends realistically with the photo-real subject.\n\n[POSTER TYPOGRAPHY OVERLAY]\nBold film title text at the top OR across the bottom of the poster:\n- Ornate Devanagari-inspired Hindi-style typography mixed with English\n- The film title should incorporate the user's name OR template_overrides\n- Smaller credit text underneath (\"starring\", \"directed by\")\n- Vintage credit-roll style typography along the bottom edge\nTypography colors: golden, deep red, or cream against the dramatic poster art.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- Hand-painted poster texture and brushwork visible\n- Dramatic theatrical lighting on subject\n- Bold film-title typography overlay (Hindi-style ornate)\n- Warm 90s Bollywood color palette\n- Larger-than-life heroic pose\n- Vintage film grain\n- Cinema billboard quality\n\n[NEGATIVE]\nNo modern minimalist movie poster design, no Hollywood-style poster, no clean digital design, no clean studio photography, no current-decade aesthetic. Must feel like a 1995 Bombay film distributor's hand-painted poster.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "studio-ghibli-anime-portrait",
    "title": "Studio Ghibli Anime Portrait",
    "description": "Hand-painted Studio Ghibli anime portrait in watercolor scenery",
    "aspect": "1:1",
    "refImages": 1,
    "outputType": "stylized",
    "refDesc": "Clear photo of the user with background visible.",
    "match": [
      "studio",
      "ghibli",
      "anime",
      "portrait",
      "hand",
      "painted",
      "watercolor",
      "scenery"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 1:1] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n[REALISM_PASS_2: SKIP]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary identity reference. The output is a STYLIZED ILLUSTRATION (not photo-realistic), but the resulting Ghibli character must clearly resemble the user — same hair color/style, same general face shape, same skin tone, same outfit colors.\n\n[OUTPUT SCENE — STUDIO GHIBLI ILLUSTRATION]\nRecreate the subject as a hand-drawn character in the unmistakable visual style of Studio Ghibli films (Hayao Miyazaki / Isao Takahata). Specifically the style of \"My Neighbor Totoro\", \"Spirited Away\", or \"Howl's Moving Castle\".\n\n[ILLUSTRATION STYLE]\n- Hand-painted watercolor background with soft visible brushstrokes\n- 2D cel-animation character drawing with clean line work\n- Large expressive eyes characteristic of Ghibli protagonists\n- Soft simplified features but still recognizable as the user\n- Gentle warm color palette\n- Hand-painted texture throughout — no digital sharpness\n\n[CAMERA / LENS SPEC]\nN/A — this is illustration, not photography. Composition follows Ghibli cinematic framing.\n\n[COLOR PALETTE — STRICT]\nSoft warm Ghibli palette — sky blues, soft greens, warm cream skin tones, gentle pastels. Watercolor texture visible. Slight color bleeding at edges.\n\n[BACKGROUND / ENVIRONMENT]\nIconic Ghibli scenery — choose one (template_overrides can specify):\n- Lush green countryside hill with wind moving through tall grass (Totoro)\n- Rooftop view of a quaint European town (Kiki's Delivery Service)\n- Soft starry night sky with glowing fireflies\n- A small wooden train station with sakura trees (Spirited Away)\n- A bustling magical bathhouse interior\nHand-painted watercolor with soft cloud highlights.\n\n[CHARACTER POSE]\nCalm contemplative pose — sitting on a hill looking at the sky, standing with arms slightly outstretched feeling the wind, OR walking with a small companion creature (totoro-style fluffy companion, soot sprite, etc).\n\n[WARDROBE]\nSimplified clothing inspired by reference image colors but in Ghibli illustration style — could be a simple dress, school uniform, or comfortable everyday outfit. Hair flowing in a gentle wind.\n\n[HARD LOCKS]\n- Recognizable as the user (same hair color/style, similar face shape)\n- Hand-painted watercolor texture throughout\n- Studio Ghibli 2D illustration aesthetic\n- Soft warm Ghibli color palette\n- Background is iconic Ghibli scenery\n- Large expressive Ghibli-style eyes\n- Calm whimsical mood\n\n[NEGATIVE]\nNo photo-realistic rendering, no 3D CGI, no anime style other than Ghibli (no Demon Slayer, no One Piece, no modern anime), no harsh digital sharpness, no AI-render plastic look, no Disney/Pixar 3D style. No text overlays.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "dirty-flash-y2k-party",
    "title": "Dirty Flash / Y2K Party",
    "description": "Candid Y2K dirty-flash party laugh — hard flash, crushed blacks",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear front-facing photo, ideally one that already feels casual/candid.",
    "match": [
      "dirty",
      "flash",
      "party",
      "candid",
      "laugh",
      "hard",
      "crushed",
      "blacks"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of facial identity, bone structure, hair, ethnicity.\n\n[OUTPUT SCENE — Y2K DIRTY FLASH MOMENT]\nRecreate the photograph as if captured on a 2008 digital point-and-shoot with direct frontal flash at a nightclub or house party — the viral \"dirty flash\" Instagram aesthetic (Flash III filter energy). Candid mid-laugh energy, not a posed studio shot.\n\n[CAMERA / LENS SPEC]\nCanon PowerShot SD1000 or Sony Cybershot — early-2000s digital point-and-shoot. Built-in flash firing at full power. 28mm equivalent fixed lens. Low-megapixel sensor look. Visible JPEG compression and digital noise.\n\n[COLOR PALETTE — STRICT]\nCrushed black background. Overexposed warm-white skin highlights on forehead, nose, cheekbones. Cool blue/purple shadow spill at frame edges. Subtle red-eye color cast in pupils. Saturated party-light color leaks (magenta, cyan) from ambient club fixtures.\n\n[LIGHTING DESIGN]\nHard direct frontal flash overpowering ambient light. Sharp specular highlights on skin. Hard-edged shadow falling directly behind subject. Background crushed to near-black except bar shelving, disco-ball glints, or colored fixture bokeh catching flash bounce.\n\n[WARDROBE / TEXTURE DETAIL]\nGoing-out outfit from reference person's vibe — dark shimmery/sparkly tank or top that catches flash. Glossy lip product. Hair slightly messy from the night. Y2K touches: butterfly or claw clips, chunky silver chain necklace, optional body glitter.\n\n[POSE / EXPRESSION]\nCandid mid-moment — genuine wide laugh OR mid-conversation surprise at the flash. Optional: holding a clear plastic cup with golden drink at waist level. Slight squint from flash hitting eyes. Head tilted naturally — never stiff catalog pose.\n\n[BACKGROUND / ENVIRONMENT]\nDark nightclub or bar — disco ball glint upper frame, out-of-focus bottle shelves, colored circular light fixture. Background mostly crushed into darkness; only flash-lit surfaces visible.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- Hard frontal flash with visible blown-out highlights on skin\n- Dark crushed background with party environment hints\n- Candid laugh / night-out energy — not polished editorial\n- Visible flash artifacts: harsh shadow behind subject, slight red-eye OK\n- Slight digital noise and JPEG compression\n- 4:5 vertical Instagram feed composition\n\n[NEGATIVE]\nNo soft lighting, no studio softbox, no golden hour, no cinematic lighting, no professional photography aesthetic, no HDR. No daytime, no outdoor sunlight. No magazine-cover quality. No text, no watermarks.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "iconic-landmark-travel-photo",
    "title": "Iconic Landmark Travel Photo",
    "description": "Candid tourist selfie at an iconic world landmark",
    "aspect": "9:16",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear front-facing photo of the user.",
    "match": [
      "iconic",
      "landmark",
      "travel",
      "candid",
      "tourist",
      "selfie",
      "world"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 9:16] | [RESOLUTION: 1K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of facial identity, hair, body type. Subject must be the same recognizable person.\n\n[OUTPUT SCENE — TRAVEL PHOTO WITH ICONIC LANDMARK]\nPlace the subject in front of an iconic world landmark, framed as a candid travel photograph taken by a friend.\n\n[LANDMARK CHOICE] — specify via template_overrides, default: Eiffel Tower Paris\nOptions:\n- Eiffel Tower (Paris, France) — golden hour or twilight blue hour\n- Big Ben + Westminster (London, UK) — overcast British sky\n- Taj Mahal (Agra, India) — sunrise pink-orange glow\n- Burj Khalifa (Dubai) — twilight with city lights\n- Statue of Liberty (NYC) — daylight\n- Colosseum (Rome) — warm afternoon\n- Brandenburg Gate (Berlin) — overcast\n- Sydney Opera House — golden hour\n- Times Square neon at night (NYC)\n\n[CAMERA / LENS SPEC]\niPhone 15 Pro back camera taken by a friend. Standard tourist composition. Slight chromatic aberration. Subject in foreground, landmark in mid-background. Subject takes up bottom 60% of frame, landmark visible in upper portion.\n\n[LIGHTING DESIGN]\nNatural ambient light appropriate to the landmark and time of day chosen. Subject slightly back-lit by ambient sky OR side-lit if golden hour. Realistic shadows. No flash.\n\n[COLOR PALETTE — STRICT]\nDetermined by chosen landmark + time of day — see above.\n\n[WARDROBE / TEXTURE DETAIL]\nTravel-appropriate outfit — keep the user's outfit from reference image OR a casual tourist-coded outfit (specify via template_overrides). Comfortable shoes. Crossbody bag. Sunglasses on head.\n\n[POSE / EXPRESSION]\nClassic tourist poses:\n- Standing front-facing with landmark behind, soft smile\n- Three-quarter angle pointing at the landmark\n- Mid-walk shot with landmark visible\n- Looking back over shoulder at the landmark with awe expression\n- Casual sitting with landmark behind\n\n[BACKGROUND / ENVIRONMENT]\nThe iconic landmark clearly visible and recognizable. Surrounding environment authentic to that location — Parisian street with cafes, London red phone booth, Indian marketplace, Dubai modern plaza, etc. NO other tourists in clear focus in foreground.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- The chosen landmark clearly visible and recognizable\n- Natural travel-photo lighting (no flash, no studio)\n- Realistic proportions between subject and landmark\n- Subject and landmark integrated naturally (correct lighting direction matching)\n- Vertical 9:16 portrait orientation\n\n[NEGATIVE]\nNo green-screen artifacts where subject doesn't blend with background, no obviously composited look, no wrong lighting on subject vs landmark, no professional photoshoot quality, no studio lighting. No text, no watermarks, no obvious tourists in front. The subject must look like they are actually there.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "anime-superhero-character",
    "title": "Anime / Superhero Character",
    "description": "Photo-realistic superhero character transformation",
    "aspect": "1:1",
    "refImages": 1,
    "outputType": "stylized",
    "refDesc": "Clear front-facing photo of the user.",
    "match": [
      "anime",
      "superhero",
      "realistic",
      "transformation"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 1:1] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n[REALISM_PASS_2: SKIP]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary identity reference. The user is being transformed into a character archetype but their face must remain clearly recognizable — same general face shape, same skin tone, same eye color, same hair color (unless the character requires a hair-color change).\n\n[CHARACTER CHOICE] — specify via template_overrides, default: Spider-Man\nOptions:\n- Spider-Man — battle-damaged red and blue suit, NYC skyline, mid-swing pose\n- Goku (Dragon Ball Z) — orange and blue gi, glowing golden aura, charged-up pose\n- Naruto — orange jumpsuit, Konoha headband, mid-jutsu hand sign\n- Marvel hero (custom suit) — colorful custom hero costume, city skyline backdrop\n- Cyberpunk warrior — neon-glowing armor, futuristic Tokyo skyline\n- Samurai — traditional armor with katana, mountain temple backdrop\n\n[STYLE]\nPhoto-realistic with cinematic comic-book-cover energy. The character costume and effects are rendered realistically with high detail, but the overall mood is heroic and dramatic.\n\n[CAMERA / LENS SPEC]\nWide-angle hero-shot framing. Slight low-angle to make subject look larger-than-life. Cinematic depth of field.\n\n[LIGHTING DESIGN]\nDramatic high-contrast lighting appropriate to the character — energy aura backlighting (Goku), city neon underlighting (Spider-Man/cyberpunk), warm temple light (samurai). Strong rim light defining the silhouette.\n\n[COLOR PALETTE — STRICT]\nDetermined by character choice. Always saturated and bold.\n\n[POSE / EXPRESSION]\nIconic heroic action pose for the character — mid-action, dynamic body angle, confident facial expression. Hero shot energy.\n\n[BACKGROUND / ENVIRONMENT]\nIconic environment for the character — NYC skyline, Konoha village, anime battle stage, futuristic Tokyo, mountain temple, etc.\n\n[HARD LOCKS]\n- Face clearly recognizable as the user (preserve facial structure)\n- Accurate character costume details\n- Dynamic heroic action pose\n- Cinematic dramatic lighting\n- High-detail comic-cover style rendering\n- Character-appropriate environment\n\n[NEGATIVE]\nNo generic costume that doesn't match the named character, no flat 2D cartoon style, no chibi/cute style (unless requested), no obvious AI-render artifacts, no face that doesn't look like the user. No text overlays.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "romantic-couple-wheat-field-sunset",
    "title": "Romantic Couple — Wheat Field Sunset",
    "description": "Magic-hour romantic couple portrait in a wheat field",
    "aspect": "4:5",
    "refImages": 2,
    "outputType": "photo",
    "refDesc": "1) Photo of one partner. 2) Photo of other partner. Both faces clearly visible.",
    "match": [
      "romantic",
      "couple",
      "wheat",
      "field",
      "sunset",
      "magic",
      "hour",
      "portrait"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — DUAL IDENTITY LOCK]\nThis composition uses TWO reference images for the two partners:\n- IMAGE 1 = partner 1. Preserve 100% of their facial identity.\n- IMAGE 2 = partner 2. Preserve 100% of their facial identity.\n\n[OUTPUT SCENE — ROMANTIC COUPLE PORTRAIT AT MAGIC HOUR]\nCinematic engagement-style portrait of the two partners in a sunlit wheat field at magic hour (30 minutes before sunset).\n\n[CAMERA / LENS SPEC]\nSony A1 with 85mm f/1.4 GM portrait lens at f/2. Shallow depth of field. Warm cinematic tone curve.\n\n[LIGHTING DESIGN]\nStrong warm golden-hour back-light creating glowing rim through hair of both subjects. Soft natural fill from ambient sky. Subtle lens flare from the setting sun. Subjects glow warmly without overexposure.\n\n[COLOR PALETTE — STRICT]\nMagic-hour palette — warm amber gold, soft peach, sun-kissed wheat tones, sage green undertones in foreground. Skin tones glowing warm.\n\n[WARDROBE / TEXTURE DETAIL]\nCoordinated romantic outfit:\n- One partner: white linen shirt, sleeves rolled up, slightly relaxed fit\n- Other partner: flowy pastel chiffon saree (blush pink, cream, or soft sage) OR a flowing cotton sundress\n- Soft natural styling, minimal jewelry, hair worn loose\nFor non-traditional couple: both in casual romantic outfits — linen shirt + flowy dress, OR matching cream tones\n\n[POSE / EXPRESSION]\nRomantic candid pose options:\n- Walking together holding hands, one slightly leading the other\n- Forehead-to-forehead intimate moment with eyes closed\n- One partner whispering/laughing at the other\n- Standing back-to-back leaning slightly\n- Sitting in the wheat field, partner 1 leaning on partner 2's shoulder\nGenuine affectionate expressions, not posed photoshoot.\n\n[BACKGROUND / ENVIRONMENT]\nGolden sun-lit wheat field stretching to horizon. Wheat stalks gently swaying. Distant tree line and warm sunset sky. Soft warm bokeh throughout the background.\n\n[HARD LOCKS]\n- 100% facial identity preserved for BOTH partners from reference images\n- Magic-hour warm golden lighting\n- Wheat field environment\n- Romantic candid pose with genuine affection\n- 85mm lens compression\n- Subtle lens flare\n- Coordinated soft romantic outfits\n\n[NEGATIVE]\nNo harsh midday lighting, no studio softbox, no flash, no awkward posed model stance, no over-stylized fashion editorial look, no urban background, no winter clothing, no other people in frame. No text, no watermarks. The output must feel like a candid engagement photo, not a magazine cover shoot.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "family-hug-emotional-moment",
    "title": "Family Hug / Emotional Moment",
    "description": "Tender candid family hug in warm intimate lighting",
    "aspect": "4:5",
    "refImages": 2,
    "outputType": "photo",
    "refDesc": "1) Photo of user. 2) Photo of family member (parent, sibling, grandparent). Both faces visible.",
    "match": [
      "family",
      "emotional",
      "moment",
      "tender",
      "candid",
      "warm",
      "intimate",
      "lighting"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — DUAL IDENTITY LOCK]\nThis composition uses TWO reference images for the two family members:\n- IMAGE 1 = user. Preserve 100% of their facial identity.\n- IMAGE 2 = family member (parent/sibling/grandparent). Preserve 100% of their facial identity.\n\n[OUTPUT SCENE — EMOTIONAL FAMILY HUG]\nTender candid moment between the user and their family member. The composition must feel emotionally genuine, not staged.\n\n[CAMERA / LENS SPEC]\nSony A7 IV with 50mm f/1.8 prime lens at f/2.8. Slightly soft natural focus. Documentary-style framing.\n\n[LIGHTING DESIGN]\nSoft natural window light from one side OR warm interior lamp light. Gentle shadows. Slightly underexposed for emotional warmth. NOT bright high-key.\n\n[COLOR PALETTE — STRICT]\nWarm earthy tones — soft creams, warm browns, gentle peachy skin. Slight desaturation for emotional weight. NOT vibrant or punchy.\n\n[WARDROBE / TEXTURE DETAIL]\nBoth subjects in everyday comfortable clothing — keep their outfits from reference images OR cozy at-home outfits (soft sweaters, simple cottons). Nothing styled or fashion-forward.\n\n[POSE / EXPRESSION]\nCandid emotional pose options (specify via template_overrides):\n- Side-hug with one arm around shoulders, both looking out a window\n- Forehead resting on the family member's shoulder, eyes gently closed\n- Mother/parent kissing user's forehead, user smiling softly\n- Both sitting on a couch, leaning on each other in quiet moment\n- Hand on the family member's hand, both looking at each other tenderly\n\nGenuine quiet emotion — NOT staged smiles. Could be tearful, content, peaceful, reflective.\n\n[BACKGROUND / ENVIRONMENT]\nCozy intimate interior — a softly-lit home living room, kitchen with warm light, garden bench, or window seat. The environment is lived-in and personal, not pristine.\n\n[HARD LOCKS]\n- 100% facial identity preserved for BOTH people from reference images\n- Genuine emotional moment, not posed\n- Warm intimate lighting\n- Documentary natural framing\n- Realistic body proportions and contact (real hands on shoulders, real weight in poses)\n- Lived-in everyday environment\n\n[NEGATIVE]\nNo staged photoshoot energy, no studio lighting, no fashion-forward styling, no fake smiles, no over-emotional crying-faces-toward-camera, no pristine \"instagram-perfect\" home, no clinical light. No text, no watermarks. Must feel like a family member took the photo, not a professional.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "old-hollywood-b-w-glamour",
    "title": "Old Hollywood B&W Glamour",
    "description": "1940s Old Hollywood black-and-white glamour studio portrait",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear front-facing photo, ideally one with a defined facial expression.",
    "match": [
      "hollywood",
      "glamour",
      "1940s",
      "black",
      "white",
      "studio",
      "portrait"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of facial identity, bone structure, eye shape.\n\n[OUTPUT SCENE — 1940s/50s OLD HOLLYWOOD GLAMOUR PORTRAIT]\nRecreate the subject as a Golden Age Hollywood star in a classic studio glamour portrait — the style of Audrey Hepburn, Greta Garbo, Cary Grant, James Dean photographs from the 1940s-50s.\n\n[CAMERA / LENS SPEC]\nLarge format 8x10 view camera OR medium-format Hasselblad 500CM with 80mm Planar lens. Sharp tack-focus on eyes, soft fall-off elsewhere. Classic Hollywood studio photography quality.\n\n[LIGHTING DESIGN]\nClassic three-point Hollywood lighting:\n- Hard key light from front-left at 45 degrees creating chiseled cheekbone shadows\n- Strong rim light from back-right defining silhouette\n- Soft fill keeping shadow side at 50% of key\n- Hair light from above highlighting the styling\nThe signature high-contrast \"butterfly\" or \"loop\" lighting pattern of George Hurrell.\n\n[COLOR PALETTE — STRICT]\nPure black and white. Rich deep blacks, luminous whites, smooth grey gradients. NO color tint at all (true monochrome, not sepia). Slight film grain.\n\n[WARDROBE / TEXTURE DETAIL]\nFOR FEMALE SUBJECTS: Vintage 1940s glamour — silk gown with shoulder details, OR a velvet wrap, OR a simple high-neck blouse. Pearls. Hair in soft Hollywood waves OR pinned-up updo. Dark defined lips (would read as red in color), defined brows, soft eyeshadow.\nFOR MALE SUBJECTS: Vintage suit with sharp lapels, OR a crisp white shirt with rolled sleeves, OR a tailored leather jacket. Hair pomaded back with side part.\n\n[POSE / EXPRESSION]\nClassic Hollywood portrait pose:\n- Three-quarter angle facing slightly into the shadow side\n- Looking directly at camera with confident assured gaze\n- Slight head tilt\n- Refined neutral expression, lips slightly parted OR soft Mona Lisa smile\n- Hand near face OR collarbone elegantly OR holding a cigarette holder (or substitute prop)\n\n[BACKGROUND / ENVIRONMENT]\nDark studio backdrop OR a vintage interior with art-deco architecture suggested in shadow. Background falls into pure black at the edges.\n\n[HARD LOCKS]\n- 100% facial identity preserved from reference image\n- Pure black and white (no color)\n- Hollywood three-point lighting with rim and hair light\n- Vintage 1940s/50s styling\n- Dark dramatic studio background\n- Sharp eye focus, soft falloff\n- Film grain texture\n- Confident classic Hollywood pose\n\n[NEGATIVE]\nNo sepia tone, no color cast, no modern fashion, no harsh digital sharpness, no current-decade styling, no Y2K, no candid look, no flat boring lighting, no daylight, no outdoor setting. Must feel like a genuine 1948 portrait from a Hollywood studio. No text.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "casual-vs-polished-post",
    "title": "Casual vs Polished Post",
    "description": "Single image — one casual vs polished phrase pair on any topic you pick",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "stylized",
    "refDesc": "Clear front-facing or three-quarter photo — you appear in both panels in business-casual attire.",
    "match": [
      "casual",
      "polished",
      "single",
      "phrase",
      "pair",
      "topic",
      "pick"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, hair, and skin tone. Same person in both panels, black blazer / business-casual outfit.\n\n[OUTPUT — WRONG VS RIGHT SINGLE POST]\nProduce ONE Instagram feed image in the viral split-panel format: an informal \"wrong\" phrase vs a polished \"right\" alternative for ONE user-chosen topic.\n\n[IMAGE TOPIC — REQUIRED FROM USER]\nDO NOT call fal_generate until the user has supplied a topic (Use Template modal, chat reply, or extra instructions). NEVER invent, assume, or default to a topic.\n\nWhen a topic IS provided (sidecar line USER CAROUSEL TOPIC (verbatim): \"...\" or the user's message), YOU must author exactly ONE wrong/right phrase pair for that topic and substitute into [PHRASE PAIR] before calling fal_generate.\n\nTopic to cover (substitute from user):\n\"<SUBSTITUTE USER'S TOPIC VERBATIM HERE>\"\n\n[STYLE — LOCKED]\nProfessional Instagram post, warm cream off-white background (#F5F3EF), editorial split-panel layout, classic black serif headline typography (Times / Georgia style), clean educator / tips aesthetic, soft even studio lighting, 4:5 portrait, high legibility.\n\n[LAYOUT — LOCKED]\nImage divided horizontally into TWO equal panels by a thin red divider line (#E32B2B, 2px) across the center.\n\nTOP PANEL (casual / wrong):\n- Subject positioned LEFT third — same person from reference, black blazer, optional dark sunglasses, cool/dismissive or neutral expression\n- RIGHT side: large black serif text with the WRONG/informal phrase (2–6 words max)\n- Below the text: red circular icon with white X (#E32B2B circle, white ✕)\n\nBOTTOM PANEL (polished / right):\n- LEFT side: large black serif text with the RIGHT/better phrase (4–12 words max)\n- Subject positioned RIGHT third — same person, NO sunglasses, warm genuine smile, approachable\n- Below the text: green circular icon with white checkmark (#4CAF50 circle, white ✓)\n\nTypography must be spelled correctly.\n\n[PHRASE PAIR — ORRYN WRITES ONE PAIR FOR THE USER'S TOPIC]\nReplace before fal_generate:\nWRONG: \"<informal phrase>\" | RIGHT: \"<polished alternative>\"\n\nRules:\n- WRONG = how people casually say it wrong in real life (short, informal)\n- RIGHT = the polished / professional / smarter way to say it\n- Pair must be specific to the topic — not generic filler\n\nExample ONLY if user topic is \"client email etiquette\":\nWRONG: \"Hey\" | RIGHT: \"Dear [Name],\"\n\n[FAL_GENERATE EXECUTION — MANDATORY]\nCall fal_generate ONCE with:\n- model: from [ENGINE:]\n- input.prompt: this brief VERBATIM with [PHRASE PAIR] substituted\n- input.image_urls: [character reference from sidecar]\n- input.preserveCharacterIdentity: true\n- input.aspect_ratio: \"4:5\"\n- input.seed: from SEED: line\n\n[HARD LOCKS]\n- Single 4:5 image, split-panel layout\n- One wrong/right pair about the user's stated topic\n- Same person, same outfit, identity locked from reference\n- Red X on top panel, green check on bottom panel\n- Serif typography, cream background, red center divider\n- Letter-perfect spelling\n\n[NEGATIVE]\nNo multi-slide layout, no listicle bullets, no Canva gradient backgrounds, no sans-serif meme typography, no missing icons, no garbled text, no watermark covering text, no 9:16, no video, no off-topic phrases.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "before-after-how-to-post",
    "title": "Before & After How-To Post",
    "description": "Single image — side-by-side before/after tips on any topic you pick",
    "aspect": "4:5",
    "refImages": 0,
    "outputType": "stylized",
    "refDesc": "No face reference needed — illustrative B&W photos are generated per topic.",
    "match": [
      "before",
      "after",
      "single",
      "side",
      "tips",
      "topic",
      "pick"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n\n[OUTPUT — BEFORE & AFTER HOW-TO SINGLE POST]\nProduce ONE Instagram feed image in the viral side-by-side \"HOW TO [TOPIC]\" infographic format.\n\n[IMAGE TOPIC — REQUIRED FROM USER]\nDO NOT call fal_generate until the user has supplied a topic (Use Template modal, chat reply, or extra instructions). NEVER invent, assume, or default to a topic.\n\nWhen a topic IS provided (sidecar line USER CAROUSEL TOPIC (verbatim): \"...\" or the user's message), YOU must author all copy below for that topic and substitute into [TITLE], [BEFORE ITEMS], [AFTER ITEMS], and [FOOTER CTA] before calling fal_generate.\n\nTopic to cover (substitute from user):\n\"<SUBSTITUTE USER'S TOPIC VERBATIM HERE>\"\n\n[NO PORTRAIT — INFOGRAPHIC ONLY]\nThis is a FLAT EDITORIAL INFOGRAPHIC — never a centered portrait or beauty headshot.\n- Canvas = beige paper + bold typography + small B&W stock-style scene photos in column headers only.\n- NEVER place a large centered face filling the frame or wrap text columns around a portrait.\n- IGNORE any sidecar character reference unless the user uploaded an optional image AND asked to appear in the small B&W photos.\n- All text letter-perfect English — spell BEFORE and AFTER correctly; no gibberish, mirrored, or nonsense text.\n\n[STYLE — LOCKED]\nViral Instagram infographic, warm beige textured paper background (#EDE8DF parchment grain), bold black sans-serif headline typography (Helvetica / Arial style, all-caps title), editorial two-column comparison layout, high legibility, 4:5 portrait.\n\n[LAYOUT — LOCKED]\nFull 4:5 vertical infographic divided into TWO equal vertical columns with a thin gutter.\n\nTOP (full width):\n- Large bold black all-caps title: HOW TO [TOPIC] — use [TITLE]\n\nLEFT COLUMN — \"BEFORE\" (bold caps under photo):\n- Square black-and-white photograph — topic-appropriate awkward/failing mood\n- Three list rows: emoji + short bad phrase — use [BEFORE ITEMS]\n\nRIGHT COLUMN — \"AFTER\" (bold caps under photo):\n- Square black-and-white photograph — topic-appropriate confident/positive mood\n- Three list rows: emoji + improved phrase — use [AFTER ITEMS]\n\nBOTTOM (full width, centered):\n- Underlined footer CTA — use [FOOTER CTA] verbatim\n\n[TITLE — ORRYN AUTHORS]\nHOW TO [TOPIC IN ALL CAPS]\n\n[BEFORE ITEMS — ORRYN WRITES 3 ROWS]\nRow N — EMOJI: \"<emoji>\" | PHRASE: \"<phrase>\"\n\n[AFTER ITEMS — ORRYN WRITES 3 ROWS]\nRow N — EMOJI: \"<emoji>\" | PHRASE: \"<phrase>\"\n\n[FOOTER CTA — ORRYN WRITES ONE LINE]\nOne punchy underlined CTA (8–14 words) + optional 👇\n\n[FAL_GENERATE EXECUTION — MANDATORY]\nCall fal_generate ONCE with:\n- model: from [ENGINE:]\n- input.prompt: this brief VERBATIM with all copy blocks substituted\n- input.aspect_ratio: \"4:5\"\n- input.seed: from SEED: line\n- input.preserveCharacterIdentity: false\n- Do NOT pass input.image_urls or input.image_url — text-to-image infographic only, unless user explicitly uploaded a ref AND asked to appear in the B&W photos\n\n[HARD LOCKS]\n- Single 4:5 infographic, side-by-side BEFORE | AFTER columns\n- All copy specific to user's topic\n- Beige parchment background, B&W square photos\n- Footer CTA underlined, letter-perfect spelling\n\n[NEGATIVE]\nNo centered portrait, no large face dominating the frame, no beauty headshot layout, no text wrapped around a face, no carousel multi-slide layout, no full-color photos, no wrong-vs-right red/green X/check layout, no watermark covering text, no 9:16, no garbled or misspelled BEFORE/AFTER text.\n\nSEED: __RANDOM_SEED__"
  },
  {
    "slug": "quote-lifestyle-post",
    "title": "Quote Lifestyle Post",
    "description": "Hyper-real you in a lifestyle scene with quote typography woven into the frame",
    "aspect": "4:5",
    "refImages": 1,
    "outputType": "photo",
    "refDesc": "Clear well-lit front-facing or three-quarter photo, full face visible, natural skin texture.",
    "match": [
      "quote",
      "lifestyle",
      "hyper",
      "real",
      "scene",
      "typography",
      "woven",
      "frame"
    ],
    "prompt": "[ENGINE: fal-ai/nano-banana-pro/edit]\n[ASPECT: 4:5] | [RESOLUTION: 2K] | [SAFETY_TOLERANCE: 6]\n[REALISM_PASS_2: SKIP]\n\n[REF_IMAGE — IDENTITY LOCK]\nUse the reference image as the primary facial and identity reference. Preserve 100% of the person's face, bone structure, eye shape, nose, lips, ethnicity, hair color/style, and natural skin tone. The subject must be hyper ultra-realistic — indistinguishable from a real photograph of the same person. Visible natural skin texture (pores, fine lines where age-appropriate), realistic iris detail, individual hair strands, authentic fabric weave. NO AI-smooth plastic skin, NO wax-doll look, NO beauty-filter blur.\n\n[OUTPUT SCENE — LIFESTYLE QUOTE POST]\nCreate a premium Instagram feed photo: the subject seated naturally in an aspirational lifestyle environment, with elegant quote typography integrated into the composition — the viral \"motivation / personal brand\" post format seen on creator feeds.\n\n[SETTING — DEFAULT]\nEuropean-style outdoor café terrace at golden hour: wrought-iron chair, small round marble table, blurred pedestrians and warm storefront bokeh behind. Subject seated relaxed, three-quarter to camera. (Override via user tweaks: rooftop skyline, airport lounge, cliff overlook, park bench, minimalist home office, beach boardwalk, library — keep seated-or-casually-posed rule.)\n\n[POSE / WARDROBE]\nNatural relaxed seated pose — leaning slightly forward with elbows on table OR one arm on chair back, calm confident expression, soft eye contact with camera. Wardrobe: elevated casual (linen shirt, neutral knit, or smart blazer) matching the person's vibe from the reference — never a costume change that hides identity.\n\n[CAMERA / LENS SPEC]\nSony A1 with 50mm f/1.4 GM at f/2.0. Shallow depth of field — tack-sharp eyes and face, creamy background bokeh. Shot like a professional lifestyle photographer or high-end iPhone 15 Pro portrait mode — NOT a studio composite.\n\n[LIGHTING DESIGN]\nNatural golden-hour side light from camera-left, warm skin tones, soft shadow under jaw, realistic catchlights in both eyes. Gentle ambient fill from environment. No harsh on-camera flash. No flat studio lighting.\n\n[QUOTE TEXT — INTEGRATED TYPOGRAPHY — REQUIRED FROM USER]\nDO NOT call fal_generate until the user has supplied quote text (Use Template modal, chat reply, or extra instructions). NEVER invent, assume, or substitute a default quote.\n\nWhen quote text IS provided (sidecar line USER QUOTE TO RENDER (verbatim): \"...\" or the user's message), render that EXACT string as typography that feels BORN INTO the photograph — not a flat Canva overlay pasted on top.\n\nQuote to render (substitute verbatim):\n\"<SUBSTITUTE USER'S QUOTE VERBATIM HERE>\"\n\nINTEGRATION RULE — pick ONE placement style that uses real negative space in THIS frame (vary across renders; do NOT default to centered text at the top):\n\nA) DEPTH-SANDWICH (preferred when bokeh background has open sky/wall): Place quote in the upper-left OR upper-right third, large but elegant. Let the subject's shoulder, hair, or chair back naturally OCCLUDE 5–15% of the letterforms so text sits BEHIND the subject in Z-depth — same depth-of-field falloff as the background (slightly softer than the face, never sharper than the subject).\n\nB) ENVIRONMENT SURFACE: Render quote as if physically ON a scene element — lightly painted/engraved on the marble café table edge, etched into frosted window glass beside the subject, or lettered on a chalkboard/menu board in the soft background bokeh. Match surface perspective, texture, and wear. Text follows the surface plane (not screen-flat).\n\nC) BOKEH CANVAS: Place quote entirely inside a soft, out-of-focus background zone (blurred storefront, sky, foliage) with typography that shares the SAME warm golden-hour color grade, subtle film grain, and micro-contrast as the photo. Text edges soft — no hard vector cutout.\n\nD) SIDE-RAIL EDITORIAL: Vertical or staggered left-margin stack in the empty lane beside the subject (subject offset to right third). Thin refined serif, generous line breaks, text color sampled from scene (cream, warm taupe, muted espresso) — NOT pure #FFFFFF unless the background demands it.\n\nTYPOGRAPHY CRAFT (all styles):\n- Modern editorial serif OR refined sans (Playfair / Canela / Freight / Helvetica Neue) — premium Instagram creator aesthetic\n- Text inherits scene lighting: warm key from camera-left, subtle ambient fill, NO uniform drop-shadow halo disconnected from the environment\n- If contrast is needed, use a whisper-thin semi-transparent warm tint behind lines (max 15% opacity) that follows the background gradient — never a solid black pill/banner\n- Letter-perfect spelling; fully readable at phone scale; never cover face, eyes, or mouth\n- Optional attribution one line below in lighter weight ONLY if user provided it\n\nANTI-PASTE-OVER (mandatory):\nThe quote must look like it was art-directed IN-camera or in a single professional retouch pass — same noise/grain, color temperature, and depth cues as the rest of the image. If it reads as a separate graphic layer floating above the photo, the render FAILS.\n\n[COLOR PALETTE — STRICT]\nWarm neutrals — cream, tan, soft gold, espresso brown, muted sage green accents in background. Skin tones natural and warm. Quote text high-contrast against background.\n\n[HARD LOCKS]\n- Hyper ultra-realistic face matching reference — same person, same ethnicity, same features\n- Subject clearly seated (or naturally posed) IN the environment — not pasted on\n- Quote text spelled correctly and fully readable\n- Quote does NOT cover face or eyes\n- Quote typography INTEGRATED into scene depth/lighting — NOT a flat top-center overlay\n- Natural golden-hour lifestyle photography aesthetic\n- Shallow depth of field, real-camera look\n- 4:5 vertical Instagram feed composition\n\n[NEGATIVE]\nNo cartoon, no anime, no 3D render, no plastic AI skin, no over-smoothed face, no wrong spelling in quote, no garbled letters, no quote blocking the face, no green-screen cutout look, no harsh flash, no stock-photo stiffness, no watermark logo, no multiple people unless user requested. No illegible typography. No flat Canva-style text overlay, no centered top banner with hard drop shadow, no solid black/white text box disconnected from scene lighting, no paste-over graphic layer floating above the photo.\n\nSEED: __RANDOM_SEED__"
  }
];

export function imageTemplateIndex(): string {
  return IMAGE_TEMPLATES.map((t) => `- ${t.slug} [${t.refImages} ref photo(s)] — ${t.title}: ${t.description}`).join("\n");
}
export function getImageTemplate(slug: string): ImageTemplate | undefined {
  return IMAGE_TEMPLATES.find((t) => t.slug === slug);
}
export function keywordMatchImageTemplate(brief: string): ImageTemplate | null {
  const b = brief.toLowerCase();
  let best: ImageTemplate | null = null; let bestScore = 0;
  for (const t of IMAGE_TEMPLATES) {
    let s = 0;
    for (const k of t.match) if (k && b.includes(k)) s += 2;
    if (s > bestScore) { bestScore = s; best = t; }
  }
  return bestScore >= 2 ? best : null;
}
