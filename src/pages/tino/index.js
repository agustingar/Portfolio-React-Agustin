import React, { useEffect, useMemo, useState } from "react";
import { Helmet, HelmetProvider } from "react-helmet-async";
import { supabase } from "../../analytics/supabase";
import "./style.css";

const PASS_KEY = "tino_pass";
const RANGES = [7, 30, 90];

const sourceLabel = (source) => {
  const map = {
    direct: "Directo",
    google: "Google",
    instagram: "Instagram",
    linkedin: "LinkedIn",
    facebook: "Facebook",
    x: "X",
    bing: "Bing",
    github: "GitHub",
    tiktok: "TikTok",
    whatsapp: "WhatsApp",
    movil: "Móvil",
    escritorio: "Escritorio",
  };
  return map[source] || source || "—";
};

const formatWhen = (iso) => {
  if (!iso) return "—";
  const date = new Date(iso);
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const Login = ({ onEnter }) => {
  const [pass, setPass] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!supabase) {
      setError("Falta REACT_APP_SUPABASE_URL y la anon key en el build.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: rpcError } = await supabase.rpc("tino_dashboard", {
      pass,
      days: 7,
    });
    setBusy(false);
    if (rpcError) {
      const msg = (rpcError.message || "").toLowerCase();
      setError(
        msg.includes("unauthorized") || msg.includes("28000")
          ? "Clave incorrecta."
          : "No hay conexión con la base. Reactiva el proyecto Supabase."
      );
      return;
    }
    sessionStorage.setItem(PASS_KEY, pass);
    onEnter(pass);
  };

  return (
    <div className="tino_login">
      <form className="tino_card" onSubmit={submit}>
        <div className="tino_mark">
          <i />
          TINO
        </div>
        <h1>Panel</h1>
        <p>Visitas, origen y páginas. Solo tú.</p>
        {error ? <p className="tino_error">{error}</p> : null}
        <label htmlFor="tino-pass">Clave</label>
        <input
          id="tino-pass"
          type="password"
          autoComplete="current-password"
          value={pass}
          onChange={(event) => setPass(event.target.value)}
        />
        <button className="tino_btn" type="submit" disabled={busy || !pass}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
};

const Bars = ({ rows }) => {
  const max = Math.max(1, ...rows.map((row) => Number(row.views) || 0));
  if (!rows.length) return <p className="tino_empty">Sin visitas en este rango.</p>;
  return (
    <div className="tino_bars">
      {rows.map((row) => (
        <div className="tino_bar" key={row.day} title={`${row.day}: ${row.views}`}>
          <i style={{ height: `${Math.max(6, (Number(row.views) / max) * 100)}%` }} />
          <small>{String(row.day).slice(8)}</small>
        </div>
      ))}
    </div>
  );
};

const Sources = ({ rows }) => {
  const max = Math.max(1, ...rows.map((row) => Number(row.views) || 0));
  if (!rows.length) return <p className="tino_empty">Aún no entra tráfico.</p>;
  return (
    <div className="tino_sources">
      {rows.map((row) => (
        <div className="tino_source" key={row.source}>
          <strong>{sourceLabel(row.source)}</strong>
          <b>{row.views}</b>
          <span>
            <i style={{ width: `${(Number(row.views) / max) * 100}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
};

const Dashboard = ({ pass, onLeave }) => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setError("");
    supabase
      .rpc("tino_dashboard", { pass, days })
      .then(({ data: payload, error: rpcError }) => {
        if (!live) return;
        if (rpcError) {
          setError("No se pudieron cargar las cifras.");
          if ((rpcError.message || "").toLowerCase().includes("unauthorized")) {
            sessionStorage.removeItem(PASS_KEY);
            onLeave();
          }
          return;
        }
        setData(payload);
      });
    return () => {
      live = false;
    };
  }, [pass, days, onLeave]);

  const byDay = data?.by_day || [];
  const bySource = data?.by_source || [];
  const byPath = data?.by_path || [];
  const recent = data?.recent || [];

  const kpis = useMemo(() => {
    const totals = data?.totals || {};
    return [
      ["Visitas", totals.views ?? "—"],
      ["Sesiones", totals.sessions ?? "—"],
      ["Hoy", totals.today ?? "—"],
      ["Orígenes", totals.sources ?? "—"],
    ];
  }, [data]);

  return (
    <div className="tino_shell">
      <aside className="tino_side">
        <div className="tino_mark">
          <i />
          TINO
        </div>
        <nav className="tino_nav">
          <span>Visitas</span>
        </nav>
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem(PASS_KEY);
            onLeave();
          }}
        >
          Salir
        </button>
      </aside>
      <main className="tino_main">
        <div className="tino_top">
          <div>
            <h1>Visitas</h1>
            <p className="tino_sub">De dónde entran y qué página abren.</p>
          </div>
          <div className="tino_ranges">
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                className={range === days ? "is_on" : ""}
                onClick={() => setDays(range)}
              >
                {range}d
              </button>
            ))}
          </div>
        </div>

        {error ? <p className="tino_error">{error}</p> : null}

        <section className="tino_kpis">
          {kpis.map(([label, value]) => (
            <article className="tino_kpi" key={label}>
              <span>{label}</span>
              <b>{value}</b>
            </article>
          ))}
        </section>

        <section className="tino_grid">
          <article className="tino_panel">
            <h2>Por día</h2>
            <Bars rows={byDay} />
          </article>
          <article className="tino_panel">
            <h2>Origen</h2>
            <Sources rows={bySource} />
          </article>
        </section>

        <section className="tino_grid">
          <article className="tino_panel">
            <h2>Páginas</h2>
            <div className="tino_table_wrap">
              <table className="tino_table">
                <thead>
                  <tr>
                    <th>Ruta</th>
                    <th>Visitas</th>
                  </tr>
                </thead>
                <tbody>
                  {byPath.length ? (
                    byPath.map((row) => (
                      <tr key={row.path}>
                        <td>{row.path}</td>
                        <td>{row.views}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={2}>Sin datos.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
          <article className="tino_panel">
            <h2>Campaña</h2>
            <div className="tino_table_wrap">
              <table className="tino_table">
                <thead>
                  <tr>
                    <th>UTM</th>
                    <th>Medio</th>
                    <th>Campaña</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.filter((row) => row.utm_source || row.utm_campaign).length ? (
                    recent
                      .filter((row) => row.utm_source || row.utm_campaign)
                      .slice(0, 8)
                      .map((row, index) => (
                        <tr key={`utm-${row.created_at}-${index}`}>
                          <td>{row.utm_source || "—"}</td>
                          <td>{row.utm_medium || "—"}</td>
                          <td>{row.utm_campaign || "—"}</td>
                        </tr>
                      ))
                  ) : (
                    <tr>
                      <td colSpan={3}>Sin UTM en este rango.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </section>

        <section>
          <article className="tino_panel">
            <h2>Últimas entradas</h2>
            <div className="tino_table_wrap">
              <table className="tino_table">
                <thead>
                  <tr>
                    <th>Cuándo</th>
                    <th>Origen</th>
                    <th>Página</th>
                    <th>Equipo</th>
                  </tr>
                </thead>
                <tbody>
                  {recent.length ? (
                    recent.map((row, index) => (
                      <tr key={`${row.created_at}-${index}`}>
                        <td>{formatWhen(row.created_at)}</td>
                        <td>{sourceLabel(row.source)}</td>
                        <td>{row.path}</td>
                        <td>{sourceLabel(row.device)}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>Sin datos.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </article>
        </section>
      </main>
    </div>
  );
};

export const Tino = () => {
  const [pass, setPass] = useState(() => sessionStorage.getItem(PASS_KEY) || "");

  useEffect(() => {
    const prev = document.body.style.paddingTop;
    document.body.style.paddingTop = "0";
    return () => {
      document.body.style.paddingTop = prev;
    };
  }, []);

  return (
    <HelmetProvider>
      <section className="tino_root">
        <Helmet>
          <title>Tino</title>
          <meta name="robots" content="noindex, nofollow" />
        </Helmet>
        {pass ? (
          <Dashboard pass={pass} onLeave={() => setPass("")} />
        ) : (
          <Login onEnter={setPass} />
        )}
      </section>
    </HelmetProvider>
  );
};
