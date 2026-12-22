import {
  ChangeDetectorRef,
  Component,
  inject,
  ElementRef,
  Input,
  ViewChild,
  provideZonelessChangeDetection,
  signal,
} from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { attachCommands, type Command } from './commands';
import { DatePipe, LowerCasePipe, NgTemplateOutlet } from '@angular/common';
import { type Interval, overlaps, requiredThrough, suggestedSlot } from './schedule';

interface Unit {
  id: number;
  name: string;
  category: string;
  location: string;
  training: string;
  description: string;
  maintenance: boolean;
  maintenanceNote: string;
}
interface Booking extends Interval {
  id: number;
  purpose: string;
  status: string;
}
interface Desk {
  demoAccess: boolean;
  role: string;
  equipment: Unit[];
  bookings: Booking[];
  occupancy: Interval[];
  qualifications: { training: string; validUntil: string }[];
}

@Component({
  selector: 'instrument-drawing',
  templateUrl: './instrument.html',
})
class InstrumentDrawing {
  @Input({ required: true }) category = '';
}

@Component({
  selector: 'lab-desk',
  imports: [FormsModule, DatePipe, LowerCasePipe, NgTemplateOutlet, InstrumentDrawing],
  templateUrl: './desk.html',
})
class App {
  readonly roles = ['researcher', 'manager', 'technician'];
  readonly timezone = Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll('_', ' ');
  desk = signal<Desk | null>(null);
  busy = signal(false);
  error = signal('');
  message = signal('');
  role = 'researcher';
  password = '';
  unitId = 0;
  start = '';
  end = '';
  purpose = '';
  valid = '';
  note = '';
  pending: Booking[] = [];
  history: Booking[] = [];
  stale = false;

  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('quick') quick!: ElementRef<HTMLButtonElement>;
  private detachCommands?: () => void;

  constructor() {
    void this.refresh();
  }
  ngAfterViewInit() {
    this.detachCommands = attachCommands(this.quick.nativeElement, () => this.commands());
  }
  ngOnDestroy() {
    this.detachCommands?.();
  }

  commands(): Command[] {
    const d = this.desk();
    if (this.busy()) return [];
    const actions: Command[] = [];
    if (d) {
      if (d.role !== 'guest') {
        actions.push({
          label: 'Review booking requests',
          hint: 'See pending bookings for all instruments',
          run: () => document.getElementById('requests')?.focus(),
        });
      }
      for (const u of d.equipment) {
        actions.push({
          label: u.name,
          hint: u.location + ' · View schedule and training',
          run: () => {
            this.select(u.id);
            this.changeDetector.markForCheck();
            document.getElementById('instrument-' + u.id)?.focus();
          },
        });
      }
      if (d.demoAccess) {
        for (const role of this.roles.filter((r) => r !== d.role)) {
          const hint =
            role === 'researcher'
              ? 'Request lab time'
              : role === 'manager'
                ? 'Review requests and training'
                : 'Manage instrument maintenance';
          actions.push({ label: 'Switch to ' + role, hint, run: () => this.login(role) });
        }
      }
    }
    actions.push({ label: 'Refresh', hint: 'Check the latest schedule', run: () => this.refresh() });
    return actions;
  }

  get unit() {
    return this.desk()?.equipment.find((u) => u.id === this.unitId);
  }

  get schedule() {
    return (this.desk()?.occupancy ?? [])
      .filter((s) => s.equipmentId === this.unitId)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  }
  get affected() {
    return (this.desk()?.bookings ?? []).filter(
      (b) =>
        b.equipmentId === this.unitId &&
        ['approved', 'pending'].includes(b.status) &&
        Date.parse(b.endsAt) > Date.now(),
    ).length;
  }
  qualification(u: Unit) {
    return this.desk()?.qualifications.find((q) => q.training === u.training)?.validUntil;
  }
  name(id: number) {
    return this.desk()?.equipment.find((u) => u.id === id)?.name;
  }

  issue(b: Booking) {
    const d = this.desk();
    const u = d?.equipment.find((unit) => unit.id === b.equipmentId);
    if (!d || !u || u.maintenance) return 'Instrument out of service.';
    if (Date.parse(b.startsAt) <= Date.now()) return 'This start time has passed.';
    if (overlaps(d.occupancy, u.id, Date.parse(b.startsAt), Date.parse(b.endsAt))) {
      return 'Overlaps an approved reservation.';
    }
    const through = requiredThrough(Date.parse(b.endsAt));
    if ((this.qualification(u) ?? '') < through) return 'Training required through ' + through + ' UTC.';
    return '';
  }

  select(id: number) {
    if (this.busy() || id === this.unitId) return;
    this.message.set('');
    this.error.set('');
    this.resetInputs(id);
  }
  resetInputs(id: number) {
    this.unitId = id;
    this.purpose = this.note = '';
    this.valid = this.unit ? (this.qualification(this.unit) ?? '') : '';
    this.suggest();
  }
  suggest() {
    const slot = suggestedSlot([...this.schedule, ...this.pending], this.unitId);
    this.start = slot.start;
    this.end = slot.end;
  }
  @ViewChild('expiry') expiry?: ElementRef<HTMLInputElement>;
  trainingFor(b: Booking) {
    this.select(b.equipmentId);
    this.valid = requiredThrough(Date.parse(b.endsAt));
    this.expiry?.nativeElement.focus();
  }

  async reload() {
    const res = await fetch('/api/desk', { cache: 'no-store' });
    if (!res.ok) throw Error('Could not load the booking desk. Refresh to try again.');
    const data: Desk = await res.json();
    const previous = this.desk()?.role;
    this.desk.set(data);
    this.stale = false;
    this.pending = data.bookings
      .filter((b) => b.status === 'pending')
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    this.history = data.bookings
      .filter((b) => b.status !== 'pending')
      .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
    if (previous !== data.role || !this.unit) {
      const first = data.equipment.find((u) => !u.maintenance) ?? data.equipment[0];
      this.resetInputs(this.unit?.id ?? first?.id ?? 0);
    }
  }
  refresh() {
    return this.act();
  }

  async act(path?: string, body?: object, success = '') {
    if (this.busy() || (path && this.stale)) return false;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    let saved = false;
    try {
      if (path) {
        const res = await fetch('/api' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const detail = await res.json().catch(() => ({}));
          if (res.status === 401 || res.status === 403) await this.reload();
          throw Error(detail.detail || 'Request failed. Refresh and try again.');
        }
        saved = true;
      }
      await this.reload();
      this.message.set(success);
      return true;
    } catch (e) {
      if (saved) {
        this.stale = true;
        this.desk.set(null);
        this.error.set('Your change was saved. Refresh to load the updated desk.');
      } else {
        this.error.set(
          e instanceof TypeError
            ? 'Connection failed. Refresh to check the latest bookings.'
            : e instanceof Error
              ? e.message
              : 'Could not reach the desk.',
        );
      }
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  login(role: string) {
    const credentials = this.desk()?.demoAccess ? { role } : { role, password: this.password };
    this.password = '';
    void this.act('/login', credentials);
  }
  async reserve() {
    const start = new Date(this.start),
      end = new Date(this.end);
    this.message.set('');
    if (!(start.getTime() > Date.now() && end > start)) {
      this.error.set('Choose a future start and an end after the start.');
      return;
    }
    if (!this.purpose.trim()) {
      this.error.set('Enter a purpose for the booking.');
      return;
    }
    if (this.conflict) {
      this.error.set('Choose another time or use the suggested hour.');
      return;
    }
    const ok = await this.act(
      '/bookings',
      {
        equipmentId: this.unitId,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        purpose: this.purpose.trim(),
      },
      'Request sent for manager review.',
    );
    if (ok) {
      this.purpose = '';
      this.suggest();
    }
  }
  get conflict() {
    return overlaps(
      [...this.schedule, ...this.pending],
      this.unitId,
      Date.parse(this.start),
      Date.parse(this.end),
    );
  }
  get needsTraining() {
    const end = Date.parse(this.end);
    return this.unit && Number.isFinite(end) && (this.qualification(this.unit) ?? '') < requiredThrough(end);
  }
  training() {
    void this.act(
      '/training',
      { equipmentId: this.unitId, validUntil: this.valid },
      'Training record saved.',
    );
  }
  decision(b: Booking, decision: 'approved' | 'declined') {
    void this.act(
      '/bookings/' + b.id + '/decision',
      { decision },
      this.name(b.equipmentId) + ' booking ' + decision + '.',
    );
  }
  async maintenance(u: Unit) {
    if (!u.maintenance && !this.note.trim()) {
      this.error.set('Enter a reason for maintenance.');
      return;
    }
    if (
      !u.maintenance &&
      !confirm('Take ' + u.name + ' out of service? All its current and upcoming bookings will be cancelled.')
    )
      return;
    const ok = await this.act(
      '/equipment/' + u.id + '/maintenance',
      { active: !u.maintenance, note: u.maintenance ? '' : this.note.trim() },
      u.name + (u.maintenance ? ' returned to service.' : ' taken out of service.'),
    );
    if (ok) this.note = '';
  }
}
bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] }).catch(console.error);
