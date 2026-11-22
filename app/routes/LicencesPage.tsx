import { useEffect, useState } from 'react';
import { codeSources } from '../lib/datasheets';
// Only the board file's attribution, not its geometry.
import { source as boardSource } from '../../content/boards/arduino-uno/board.json';
import { source as picoSource } from '../../content/boards/raspberry-pi-pico/board.json';

interface ShippedPackage {
  name: string;
  version: string;
  license: string;
  repository?: string;
  texts: { file: string; text: string }[];
}

type Loaded = { kind: 'loading' } | { kind: 'ready'; list: ShippedPackage[] } | { kind: 'missing' };

const repoUrl = (r: string) =>
  r.startsWith('http')
    ? r
    : r.startsWith('github:')
      ? `https://github.com/${r.slice(7)}`
      : undefined;

/** Packages with their licences; each opens to show its licence texts. */
function PackageList({ list }: { list: ShippedPackage[] }) {
  return (
    <ul className="licence-list">
      {list.map((p) => {
        const url = p.repository ? repoUrl(p.repository) : undefined;
        return (
          <li key={`${p.name}@${p.version}`}>
            <details>
              <summary>
                <span className="mono">{p.name}</span> {p.version}
                <span className="muted">, {p.license}</span>
              </summary>
              {url && (
                <p>
                  <a href={url} target="_blank" rel="noreferrer">
                    {url.replace(/^https:\/\//, '')}
                  </a>
                </p>
              )}
              {p.texts.length ? (
                p.texts.map((t) => (
                  <pre
                    key={t.file}
                    className="licence-text"
                    role="region"
                    tabIndex={0}
                    aria-label={`${p.name} ${t.file}`}
                  >
                    {t.text}
                  </pre>
                ))
              ) : (
                <p className="muted">
                  The package declares {p.license} but includes no licence file; see its repository.
                </p>
              )}
            </details>
          </li>
        );
      })}
    </ul>
  );
}

/** The open-source code and content the app is built from, with their licences. */
export function LicencesPage() {
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [compilerParts, setCompilerParts] = useState<ShippedPackage[] | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}compiler/licences.json`)
      .then((r) => (r.ok ? (r.json() as Promise<ShippedPackage[]>) : null))
      .then(
        (list) => live && setCompilerParts(list),
        () => undefined,
      );
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}third-party-licences.json`)
      .then((r) =>
        r.ok
          ? (r.json() as Promise<ShippedPackage[]>)
          : Promise.reject(new Error(String(r.status))),
      )
      .then(
        (list) => live && setLoaded({ kind: 'ready', list }),
        () => live && setLoaded({ kind: 'missing' }),
      );
    return () => {
      live = false;
    };
  }, []);
  const source = boardSource as { attribution: string; license: string };

  return (
    <div className="page licences-page">
      <h1>Licences</h1>
      <p>
        Hardware Explorer’s own code is open source under the MIT licence. It is built with the
        content and the open-source packages below, each under its own licence.
      </p>

      <h2>Content</h2>
      <ul className="licence-content">
        <li>
          {source.attribution}. Licence: {source.license}.
        </li>
        <li>
          {(picoSource as { attribution: string }).attribution}. Licence:{' '}
          {(picoSource as { license: string }).license}.
        </li>
        <li>
          The simulated Pico's boot ROM is built from Raspberry Pi's{' '}
          <a
            href="https://github.com/raspberrypi/pico-bootrom-rp2040"
            target="_blank"
            rel="noreferrer"
          >
            pico-bootrom-rp2040
          </a>{' '}
          (tag b2), under its{' '}
          <a href={`${import.meta.env.BASE_URL}sketches/pico/bootrom-LICENSE.txt`}>
            BSD-3-Clause licence
          </a>
          , without its floating-point routines, which are licensed only for use on an RP2040.
        </li>
        {codeSources.map((c) => (
          <li key={c.id}>
            <a href={c.url} target="_blank" rel="noreferrer">
              {c.title} {c.version}
            </a>
            , quoted in explanations. Licence: {c.license}.
          </li>
        ))}
        <li>
          Datasheets are shown from their manufacturers’ files; each viewer page names its source
          and terms.
        </li>
      </ul>

      <h2>Packages in the app</h2>
      {loaded.kind === 'loading' && <p className="muted">Loading the list…</p>}
      {loaded.kind === 'missing' && (
        <p className="muted">
          The list is made by the production build (<span className="mono">npm run build</span>), so
          it is not available on the development server.
        </p>
      )}
      {loaded.kind === 'ready' && (
        <>
          <p className="muted">
            {loaded.list.length} packages, recorded by the build from the code that actually ships.
          </p>
          <PackageList list={loaded.list} />
        </>
      )}

      <h2>The compiler</h2>
      <p>
        The Code tab compiles sketches in the browser with GCC and GNU Binutils built to
        WebAssembly. They are free software: you may share and change them under the GPL. Their
        exact sources are the official releases linked below, with Arduino’s published patches;{' '}
        <a
          href="https://github.com/KaanSerdaroglu/Hardware/tree/main/tools/compiler"
          target="_blank"
          rel="noreferrer"
        >
          tools/compiler
        </a>{' '}
        in this project’s repository names every download, patch and option and rebuilds the same
        files.
      </p>
      {compilerParts ? (
        <PackageList list={compilerParts} />
      ) : (
        <p className="muted">Loading the list…</p>
      )}
    </div>
  );
}
