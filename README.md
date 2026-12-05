# EMOTION.exe

## Project Title and Name

- **Project title:** EMOTION.exe
- **Name:** Nell Yabushita

## Project Overview

Sometimes it's hard to put feelings and dreams into words. I made EMOTION.exe to help people express them through visuals. On the Emotion page, users can describe how they feel, and AI analyzes their emotions to create animated art. On the Dream page, users can turn a dream description into an image.

## Main Features

- **Emotion page:** I let users describe how they feel, then I turn the emotion results into art.
- **Fluid and Particles modes:** I created two animated styles for the emotion art.
- **Dream page:** Signed-in users can describe a dream, generate an image, view it in fullscreen, and download a screenshot.
- **Accounts:** I added email and password sign-up, login, and logout. The login stays active after a page refresh. The Account page shows the user's email, user ID, and last login time.
- **User records:** After sign-up or login, I save the user's UID, email, and last login time in Firestore. I use the UID as the document ID, so the same user's record is updated next time. I do not save passwords in Firestore.
- **Responsive layout:** I made the pages work on smaller screens too.

## Technologies Used

- I built the pages with HTML, CSS, and JavaScript modules.
- I used the Gradio JavaScript client to connect the Emotion page to a Hugging Face Space.
- I used Three.js to make the Emotion page's Fluid and Particles visuals.
- I used a Cloudflare Worker and Workers AI with FLUX.1-schnell to generate Dream images. A SQLite-backed Durable Object keeps track of each user's generation requests.
- I used CSS and the Canvas API for the Dream preview, animated effects, and screenshot download.
- I connected Firebase Authentication and Firestore with Firebase SDK imports from a CDN.
- I chose DM Mono and Space Grotesk from Google Fonts for the site's text.
- I created the original logo in Figma.

## Hugging Face Integration

I chose Hugging Face for emotion analysis because I found a Space that could read a short description and tell me which emotions it detected. I could use those results to shape the artwork without training my own model.

For the Emotion page, I connected to the `cirimus/emotion-detection-demo` Hugging Face Space. I send the user's text to `/analyze` and pass the `UltraBERT 380M (Recommended)` option. I read the emotion results from the Space's response and use Three.js in the browser to make the animation.

I try the Emotion Space without a Hugging Face token first. If the Space asks for one, users can enter their own token on the Emotion page. I only keep it in memory while the page is open.

## Dream Image Generation

I use Cloudflare Workers AI to run FLUX.1-schnell. When someone clicks **Build dream world**, the Dream page sends their description and Firebase ID token to my Cloudflare Worker. The Worker checks that they're signed in, runs the model with four inference steps, and sends the image back to the page. The page shows a loading animation while it waits.

I add animated particles and effects over the image based on words in the description. For example, a snowy dream can have falling snow, and a space dream can have twinkling stars. Other effects include rain, bubbles, fog, light rays, and glow. The image also shifts slightly as the pointer moves over the preview.

**Fullscreen** expands the preview. **Download screenshot** saves a PNG of the image with the animated effects captured at that moment.

## Firebase Integration

I use Firebase Authentication for email and password sign-up, login, and logout. Firebase keeps users logged in after a refresh. I put the shared Firebase setup in `firebase-auth.js` so I can use it on other pages too.

When someone signs up or logs in, I save their `uid`, `email`, and `lastLogin` in Cloud Firestore at `users/{uid}`. I use a server timestamp for `lastLogin`. If the document is already there, I update it. The Firestore rules let signed-in users read and update their own record. I do not save passwords or dream images in Firestore.

The Account page shows the signed-in user's email, UID, and last login time. Users can log out from there. If they open the Account page while signed out, the site sends them to the login page first.

## Design Process

I created the original logo in Figma and added it to the site as `logo.svg`. I chose a dark background with purple and pink gradients to get the futuristic look I wanted. I used Space Grotesk for headings and DM Mono for the interface. I also added grid lines, a subtle noise effect, glowing shapes, and moving particles.

My instructor told me that the text was too small, so I made the fonts bigger across the pages and made the small text easier to read. I kept the large headings, colors, and layout I had already chosen.

### Logo Design

I designed the EMOTION.exe logo by hand in Figma without using AI. I wanted it to feel futuristic and digital, like the website. I kept it simple so it would fit with the dark background and purple color palette.

## Development Stages

1. I built the first version of the website.
2. I designed the page layout and interface.
3. I connected Hugging Face emotion analysis.
4. I added the Fluid animation.
5. I added the Particles animation.
6. I connected emotions to the animation.
7. I fixed bugs and other issues.
8. I improved the visual quality.
9. I added Firebase Authentication and login that stays active after a refresh.
10. I created the responsive Dream page.
11. I connected the Dream page to Cloudflare Workers AI and FLUX.1-schnell.
12. I added Firestore user records.
13. I made the text larger and easier to read after my instructor's feedback.
14. I added my Figma logo and made it the website favicon.
15. I added the Account page and finished the Dream effects, fullscreen preview, and screenshot download.

## AI Prompts & Development Log

I kept the prompts below to show how I used AI while building the project. I left the Firebase configuration values out because they are not needed here.

### Dream page interface prompt

> I want to add another page to my website where users can describe a dream they had and turn it into an AI-generated image.
>
> - Create a new page called dream.html.
> - Keep the same dark, futuristic design, colors, fonts, and background animations as my current website.
> - Add a navigation link called "Dream" so users can switch between the Emotion and Dream pages.
> - Add a text area where users can describe their dreams.
> - Add a "Generate Dream" button and a section where the generated image will appear.
> - Keep the existing Firebase login and logout functionality working on both pages.
> - Make sure the page is responsive.
>
> For now, I only want to create the page and its UI. I will connect the AI image generation API later.
>
> Please don't change or remove any of the existing emotion analysis or animation features.

I built the first Dream page with a text box, a place to show the image, and a layout that worked on smaller screens. I also added Dream to the navigation.

### Firebase Authentication prompt

> I want to add a login and sign-up feature to my EMOTION.exe website using Firebase Authentication.
>
> I already created a Firebase project, enabled Email/Password authentication, and added the authorized domains.
>
> - Create a Login and Sign Up page.
> - Add a Login button to the navigation.
> - Allow users to create an account, log in, and log out.
> - Keep users logged in even if they refresh the page.
> - Show error messages if something goes wrong.
> - Add an option to show or hide the password.
>
> For the design, I want to keep the same dark, futuristic style as my current website. Please use the same colors, fonts, gradients, and overall atmosphere.
>
> I'm also planning to create another page where users can turn their dreams into images, so I want to be able to use the same login system for that page later.
>
> Please use the Firebase SDK through CDN imports instead of npm and make sure it works with GitHub Pages and Live Server.
>
> Don't change any of the existing emotion analysis, Hugging Face, Fluid, or Particles features. Also, don't hardcode any private API tokens.
>
> Please don't open Chrome automatically. I'll test everything myself using Live Server.
>
> Let me know what files you created or changed.
>
> Here is my Firebase configuration. The configuration values were provided during development and are intentionally left out here.

I added email and password sign-up, login, and logout with Firebase. I also added a show-password option and kept users signed in after a refresh.

### FLUX.1-schnell integration prompt

> I want to connect my Dream page to Hugging Face FLUX.1-schnell so users can turn their dreams into images.
>
> I tested this Space on Hugging Face, and it generated an image successfully.
>
> Please use the same Gradio client setup as my Emotion page.
>
> I want users to be able to:
>
> - Describe their dream and click Generate Dream.
> - See a loading animation while the image is being generated.
> - See the generated image on the right side.
> - Download the generated image.
> - Generate a new image with a different dream.
>
> Use 1024 x 1024 for the image size and 4 inference steps for better image quality.
>
> Please also handle loading and error messages. Try without a Hugging Face token first. If a token is required, let users enter their own token without hardcoding or permanently storing it.
>
> Keep the current design, background animation, and layout. Don't change the Emotion page or Firebase authentication.
>
> Make sure it works on both Live Server and GitHub Pages without requiring npm.
>
> Here is the JavaScript API code from Hugging Face:

```js
import { Client } from "@gradio/client";

const client = await Client.connect("black-forest-labs/FLUX.1-schnell");
const result = await client.predict("/infer", {
    prompt: "Hello!!",
    seed: 0,
    randomize_seed: true,
    width: 256,
    height: 256,
    num_inference_steps: 1,
});

console.log(result.data);
```

I connected the first version of Dream to FLUX.1-schnell through Hugging Face. I added a loading animation, an image preview, and a download button.

### Generated image placeholder prompt

> The dream image generation is working, but the placeholder text and icon are still showing on top of the generated image.
>
> I want them to disappear once the image is generated. They should only be visible before an image is generated.
>
> Please keep everything else the same.

I fixed the preview so the placeholder text and icon disappeared when the generated image was ready.

### Switching Dream to Cloudflare Workers AI

I had trouble with Hugging Face authentication and hit generation limits, so I switched Dream to Cloudflare Workers AI with FLUX.1-schnell. I connected the Worker to my existing Firebase login so users can sign in and generate images without entering their own Hugging Face token on the Dream page.

#### Prompt I used to connect the deployed Worker

> I successfully deployed the Cloudflare Worker.
>
> Here is my Worker URL:\
> [https://emotion-dream-image.subnell00.workers.dev](https://emotion-dream-image.subnell00.workers.dev)
>
> Please add this URL to dream-config.js and connect the Dream page to the Worker.
>
> Make sure the image generation works with the existing Firebase login. Please keep the current design, animations, and all buttons.
>
> Do not change the Emotion, About, or Account pages. Also, keep everything on the free plan.

I added the Worker URL to the Dream settings and connected it to the existing Firebase login. Signed-in users could then generate images through the Worker.

## How to Run

1. I open the project folder in Visual Studio Code and start `index.html` with Live Server on port `5500`.
2. I open the site at `http://localhost:5500` or `http://127.0.0.1:5500`. I use a local server because the pages load JavaScript modules. The website itself has no npm install or build step.
3. I sign in, open Dream, enter a description, and click **Build dream world**. I need an internet connection for Firebase, Hugging Face, the Dream Worker, and the libraries and fonts the site loads.

The current Worker URL is already set in `dream-config.js`. If I set up my own Firebase project or deploy the site somewhere new, I use these steps.

1. I register a Firebase web app, put its web config in `firebase-auth.js`, enable Email/Password sign-in, and add my local and published hostnames to Firebase Authentication's authorized domains.
2. I create a Cloud Firestore database and publish the rules from `firestore.rules`.
3. I use the Workers Free plan in Cloudflare. In `cloudflare-worker/wrangler.jsonc`, I set `FIREBASE_PROJECT_ID` to my Firebase project ID and add the exact website origins to `ALLOWED_ORIGINS`, including the scheme and local port where needed. The file already defines the Workers AI and Durable Object bindings.
4. With Node.js and npm installed for Wrangler, I run these commands from the project folder. [Wrangler deployment docs](https://developers.cloudflare.com/workers/wrangler/commands/workers/#deploy)

   ```sh
   cd cloudflare-worker
   npx wrangler login
   npx wrangler deploy
   ```

5. I put the deployed `workers.dev` base URL in `dream-config.js`, then serve the website locally or publish the static files on GitHub Pages.

## Current Limitations

- A dream description can be up to 1,000 characters. Each signed-in account can make up to 2 generation requests in a rolling minute and 8 in a rolling 24-hour period. A request counts once it reaches the image model step, even if generation fails.
- The Workers Free plan gives the Cloudflare account 10,000 Neurons of Workers AI usage per day. Neurons measure how much AI processing is used, so this is a shared usage limit across users. If the account reaches the limit, image generation has to wait until the allowance resets at midnight UTC. [Cloudflare Workers AI pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/)
- Emotion analysis depends on the Hugging Face Space being available. Dream generation depends on Cloudflare Workers AI being available. The site shows an error if either service fails.
- Dream images are available to download from the preview. I have not added a saved dream gallery, password recovery, or email verification.

## Live Website

[https://nellyabushita.github.io/EMOTION-exe/](https://nellyabushita.github.io/EMOTION-exe/)

## GitHub Repository

[https://github.com/Nellyabushita/EMOTION-exe](https://github.com/Nellyabushita/EMOTION-exe)
