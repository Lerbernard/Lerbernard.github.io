# lerbernard.github.io

My personal site: https://lerbernard.github.io

It's one page of plain HTML, CSS and JavaScript, with no build step. GitHub Pages publishes whatever is on `main`.

- `index.html`: the page and its text
- `images/`: photos and screenshots
- `styles.css`: layout, colors and the dark theme. The colors are at the top of the file.
- `script.js`: the light/dark switch, the phone menu, the résumé viewer, tic-tac-toe, the chess demo and the emission spheres
- `arm.js`: the robot arm that plays tic-tac-toe. It works out the joint angles for each move.
- `fonts/`: Archivo, free to use under the license in `fonts/OFL.txt`
- `Lee_Bernard_Resume.pdf` and `images/resume-preview.jpg`: my résumé and the picture of it that phones show. Change both together.
- `paper-ar-sustainability.pdf`: the accepted version of our ICIICE 2026 paper. IEEE requires the copyright notice on its first page.
- `poster-*.pdf`: posters linked from the projects

To see it on your own computer, run this in the folder and open http://localhost:8765:

```bash
python -m http.server 8765
```
