# Akihabara After Rain

**[Walk online](https://amizaki.github.io/akihabara-rt/)** · [Route Q at dusk](https://amizaki.github.io/akihabara-rt/?route=Q&hour=18.7&weather=after&single) · [简体中文](README.md) · [Download the full project](https://github.com/amizaki/akihabara-rt/archive/refs/heads/main.zip)

**[▶ Watch the full film · 2:39](https://amizaki.github.io/akihabara-rt/film.html?lang=en)** · [Download the 1080p MP4 · 244 MB](https://github.com/amizaki/akihabara-rt/releases/download/route-q-v1.0/Akihabara-Route-Q.mp4)

In this 30-second preview, follow the reflections from Chūō-dōri to the lanterns on Junk Street. The full film has eight chapters. Jump into the 3D walk at any point.

https://github.com/user-attachments/assets/2f7fe86f-83cb-44ae-8741-aa2c29c428d9

Come up the stairs at **Exit 3 of Akihabara Station** on the Hibiya Line. Cross the JR station concourse and follow the signs through Electric Town to Chūō-dōri. Press **V** anywhere along the way to take the camera down a side street, or fly up to the railway bridge and wait for a Sōbu Line train.

Built in Blender, the district runs in real time in **Three.js and WebGL 2**. Its 34 camera routes cover about 5.57 km in total, including overlaps. Pick any of 878 viewpoints to watch pedestrians, traffic, trains and changing weather. The images and map below come from the web viewer.

## Take a first walk

[Start at Exit 3](https://amizaki.github.io/akihabara-rt/) in a desktop browser with WebGL 2. No sign-in or download is required. The viewer shows the station first. While 街区加载中 appears in the upper left, the viewer loads pedestrians, traffic and sharper textures in the background. Distant buildings stream as you move. Wi-Fi is recommended for the full walk.

To explore offline, follow these steps.

1. [Download the ZIP](https://github.com/amizaki/akihabara-rt/archive/refs/heads/main.zip) and extract the entire folder. Keep `media/` in place.
2. Open **`index.html` at the repository root** in a desktop browser with WebGL 2. Once downloaded, the viewer runs offline without a server, Node.js or Blender.
3. Let Route A play, or press **M** for the route map. The interface is in Chinese. Use the top-right speaker for ambient audio and the weather button for weather and Tokyo time. If playback stutters, open the gear menu and choose 均衡 (Balanced) or 轻量 (Low).

### Route A · From the station to Electric Town

| Near Exit 3 · 00:02 | Route A · Start on the right |
| --- | --- |
| ![Illuminated shops and posters beneath the station arcade](docs/images/station.png) | ![A yellow line runs west through the station, then north along Chūō-dōri](docs/images/route-a.png) |

Follow the cool white lights under the arcade. The camera reaches the east–west passage at about **01:57** and the Electric Town exit at **02:38**. Seek to **03:08** to find the crossing in the image below. Continue on routes Q and S for narrower streets and electronics shops.

![Pedestrians cross a wet street in Electric Town, with shop signs reflected in the asphalt](docs/images/electric-town.png)

### Route P · One corner, two times of day

| 13:24 · Clear | 22:00 · Showers |
| --- | --- |
| ![Blue sky reflected in the glass facade on a clear afternoon](docs/images/chuo-day.png) | ![Headlights and storefronts reflected in the wet crossing at night](docs/images/chuo-night.png) |

Pause at the start of Route P. Switch from 晴天 (Clear) to 阵雨 (Showers) and watch the glass tower on the left, the headlights and the asphalt between the painted stripes. Try 雨后 (After rain), 阴天 (Overcast) and 薄雾 (Mist) to see how far you can look down the avenue.

### Viewpoint 24 · Above Chūō-dōri

![A Sōbu Line train crosses the green railway bridge over traffic on Chūō-dōri](docs/images/viaduct.png)

Open the map, select 自由机位 (Viewpoints) and choose number 24. Press **H** to hide the controls. Once the train has passed, fly down to street level and follow the road underneath the bridge.

## Controls

| Input | Action |
| --- | --- |
| V / Space | Toggle guided and free camera / Pause or resume the camera |
| M / Esc | Open the map / Close a panel |
| W A S D / Shift | Move / Move faster |
| Drag / Scroll | Look around / Zoom |
| G / Q, E | Toggle walking and flying / Descend, ascend |
| H / F | Hide controls / Full screen |

Walking uses sampled ground heights. Switch to flight with G if you get stuck near stairs, complex interiors or the edge of the district.

## Build from source

The repository includes a ready-to-run build. For development, use Node.js 20 or newer and run the following commands from the repository root.

```sh
npm ci
npm run build
npm test
npm run test:assets
```

- [src/main.js](src/main.js) handles input and controls. [flow.js](src/flow.js) drives the camera, pedestrians, traffic and transitions between routes.
- [engine.js](src/engine.js) and the [street shader](src/street.frag.glsl) handle lighting, reflections and wet surfaces. [world.js](src/world.js) loads scene tiles around the camera.
- [media/](media/) contains exported geometry, textures, lighting, navigation and animation. The build reuses these assets, bundles the client into `core.js` and copies the HTML, CSS and icon. The [film player](film.html) uses the 720p copy in the project. The [1080p master](https://github.com/amizaki/akihabara-rt/releases/tag/route-q-v1.0) is available in Releases. The Blender master file is separate.
- GitHub Pages serves the root of `main`. Route A starts with `media/entry.js`, then replaces each preview tile with the full model. Append `?full` to load the original startup set before the first frame.
- Preview assets are included. After changing the source assets, run `node prepare-entry.mjs` to rebuild the station geometry. To recreate the texture and lighting previews, run `npm install --no-save --package-lock=false @napi-rs/canvas@0.1.85` followed by `node prepare.mjs`.
- The two test suites check camera travel and route transitions, then geometry and indices. Check visual changes in a browser. To reproduce the Route A crosswalk shot, append `?route=A&t=188&hour=16.6&weather=after&pause` to `index.html` in the address bar.

## Sources and credits

This interpretation combines buildings and storefronts from several years. Traffic, weather and shop activity are simulated. Please use an actual map for navigation.

The district incorporates Project PLATEAU data from the Tokyo Metropolitan Government and Japan’s Ministry of Land, Infrastructure, Transport and Tourism (CC BY 4.0), with changes to coordinates, geometry and appearance. Poly Haven and Mint supplied skies, materials and character models. Some ad illustrations were created with generative image tools. Open [credits.html](credits.html) in the extracted folder for the source list, modifications and third-party licenses. Brands, trademarks and individual assets retain their respective rights. No project-wide open-source license has been assigned.
