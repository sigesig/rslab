import React from "react";

/** Placeholder for the UI polish branch's shared controls (same API); replaced when that lands. */
export function Heading({ children }: { children: React.ReactNode }) {
    return <p style={{ color: "#ff981f", margin: "6px 0 2px" }}>{children}</p>;
}

export function ChoiceGroup({ label, value, options, onPick }: { label: string; value: string; options: { value: string; label: string }[]; onPick: (value: string) => void; live?: boolean }) {
    return (
        <div role="radiogroup" aria-label={label}>
            <Heading>{label}</Heading>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                {options.map((option) => (
                    <button key={option.value} type="button" role="radio" aria-checked={option.value === value} onClick={() => option.value !== value && onPick(option.value)} style={{ color: option.value === value ? "#ffff00" : "#ffffff" }}>
                        {option.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

export function ChoiceButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button type="button" aria-pressed={on} onClick={onClick} style={{ color: on ? "#ffff00" : "#ffffff" }}>
            {children}
        </button>
    );
}
