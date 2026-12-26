import { useEffect, useRef } from 'react';

export function Credits({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} className="slip" aria-labelledby="credits-title" onClose={onClose}>
      <h2 id="credits-title">Credits</h2>
      <p>
        Kanji readings and meanings come from <a href="https://www.edrdg.org/wiki/index.php/KANJIDIC_Project">KANJIDIC</a>, the
        property of the <a href="https://www.edrdg.org/">Electronic Dictionary Research and Development Group</a>, used under
        its <a href="https://www.edrdg.org/edrdg/licence.html">licence</a>.
      </p>
      <p>
        The N5 to N1 groups are based on <a href="http://www.tanos.co.uk/jlpt/">Jonathan Waller’s JLPT lists</a>. There’s no
        official JLPT kanji list. Both were compiled in <a href="https://github.com/davidluzgouveia/kanji-data">kanji-data</a>.
      </p>
      <p>
        Stroke orders come from <a href="https://kanjivg.tagaini.net">KanjiVG</a> by Ulrich Apel and contributors, simplified for this
        site, under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>.
      </p>
      <p>Typefaces: Dela Gothic One, DotGothic16, Zen Kaku Gothic New and Klee One, under the SIL Open Font License.</p>
      <div className="slip-actions"><button className="lantern-button" onClick={() => dialog.current?.close()}>Close</button></div>
    </dialog>
  );
}
