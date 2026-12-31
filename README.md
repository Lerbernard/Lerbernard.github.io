# lerbernard.github.io

My personal site: https://lerbernard.github.io

It's one page of plain HTML, CSS and JavaScript, with no build step. GitHub Pages publishes whatever is on `main`.

- `index.html`: the page and its text
- `images/`: photos, posters and screenshots
- `styles.css`: layout, colors and the light theme. The colors are at the top of the file.
- `script.js`: the light/dark switch, the phone menu, the changing headline, the résumé viewer and tic-tac-toe
- `fonts/`: Archivo, free to use under the license in `fonts/OFL.txt`
- `Lee_Bernard_Resume.pdf` and `images/resume-preview.jpg`: my résumé and the picture of it that phones show. Change both together.
- `paper-ar-sustainability.pdf`: the accepted version of our ICIICE 2026 paper. IEEE requires the copyright notice on its first page.
- `poster-*.pdf`: posters linked from the projects

To add a project, copy one of the `<li class="tl-item">` blocks in the Projects section of `index.html` and change the date, text, tags and links. The newest one goes first.

To see it on your own computer, run this in the folder and open http://localhost:8765:

```bash
python -m http.server 8765
```
