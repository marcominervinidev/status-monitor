import { useId, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import type { ApiClient, MonitorInput } from './api-client';
import { ErrorMessage, Loading } from './common';
import { links } from './routes';
import { messageOf, useData } from './use-data';

const NEW_MONITOR: MonitorInput = {
  name: '',
  url: '',
  intervalSeconds: 60,
  expectedStatus: 200,
  timeoutSeconds: 5,
  active: true,
};

export function AddMonitorPage({ api }: { api: ApiClient }) {
  return (
    <MonitorForm
      heading="Add monitor"
      initial={NEW_MONITOR}
      save={(input) => api.createMonitor(input)}
    />
  );
}

export function EditMonitorPage({ api, id }: { api: ApiClient; id: string }) {
  // Loaded once: a refresh must not overwrite what is being typed.
  const { data, error } = useData(
    async () => {
      const monitor = (await api.listMonitors()).find((entry) => entry.id === id);
      if (!monitor) throw new Error('Monitor not found');
      return monitor;
    },
    { refresh: false },
  );
  if (!data) return error === undefined ? <Loading /> : <ErrorMessage text={error} />;
  return (
    <MonitorForm
      heading="Edit monitor"
      initial={data}
      save={(input) => api.updateMonitor(id, input)}
    />
  );
}

interface MonitorFormProps {
  heading: string;
  initial: MonitorInput;
  save: (input: MonitorInput) => Promise<unknown>;
}

function MonitorForm({ heading, initial, save }: MonitorFormProps) {
  // Numbers are kept as typed, so that a field can be empty for a moment.
  const [name, setName] = useState(initial.name);
  const [url, setUrl] = useState(initial.url);
  const [interval, setInterval] = useState(String(initial.intervalSeconds));
  const [status, setStatus] = useState(String(initial.expectedStatus));
  const [timeout, setTimeout] = useState(String(initial.timeoutSeconds));
  const [active, setActive] = useState(initial.active);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const activeId = useId();

  async function submit(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    try {
      await save({
        name,
        url,
        intervalSeconds: Number(interval),
        expectedStatus: Number(status),
        timeoutSeconds: Number(timeout),
        active,
      });
      window.location.hash = links.overview;
    } catch (failure) {
      setError(messageOf(failure));
      setSaving(false);
    }
  }

  return (
    <>
      <h1>{heading}</h1>
      <form onSubmit={(event) => void submit(event)}>
        <Field label="Name" value={name} onValue={setName} maxLength={200} />
        <Field label="URL" value={url} onValue={setUrl} type="url" maxLength={2048} />
        <Field
          label="Interval (seconds)"
          value={interval}
          onValue={setInterval}
          type="number"
          min={5}
          max={86400}
        />
        <Field
          label="Expected status"
          value={status}
          onValue={setStatus}
          type="number"
          min={100}
          max={599}
        />
        <Field
          label="Timeout (seconds)"
          value={timeout}
          onValue={setTimeout}
          type="number"
          min={1}
          max={30}
        />
        <div className="checkbox">
          <input
            id={activeId}
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          <label htmlFor={activeId}>Active</label>
        </div>
        <ErrorMessage text={error} />
        <button type="submit" disabled={saving}>
          Save
        </button>
      </form>
    </>
  );
}

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  onValue: (value: string) => void;
}

function Field({ label, onValue, ...input }: FieldProps) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} required {...input} onChange={(event) => onValue(event.target.value)} />
    </div>
  );
}
