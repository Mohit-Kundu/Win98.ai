import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

interface Props {
  path: string;
  /** Resolves and opens the folder at `path`. */
  onNavigate: (path: string) => void;
}

/** Path bar: click a segment to jump to that folder, or click the empty area to type a path. */
export function AddressBar({ path, onNavigate }: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(path);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  const startEdit = () => {
    setDraft(path);
    setEditing(true);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      setEditing(false);
      const target = draft.trim();
      if (target && target !== path) onNavigate(target);
    } else if (e.key === 'Escape') setEditing(false);
  };

  if (editing) {
    return (
      <input
        ref={input}
        type="text"
        className="explorer-path explorer-path-input"
        aria-label="Address"
        value={draft}
        spellCheck={false}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => setEditing(false)}
      />
    );
  }

  const names = path.split('\\').filter(Boolean);
  return (
    <div className="explorer-path" aria-label="Current folder" onClick={startEdit} title="Click to type a path">
      {names.map((name, i) => (
        <span key={i} className="explorer-path-part">
          {i > 0 && <span>\</span>}
          <button
            type="button"
            className="explorer-path-seg"
            onClick={(e) => {
              e.stopPropagation();
              onNavigate(names.slice(0, i + 1).join('\\') + (i === 0 ? '\\' : ''));
            }}
          >
            {name}
          </button>
        </span>
      ))}
      {names.length === 1 && <span>\</span>}
    </div>
  );
}
