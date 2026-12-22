import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';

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
interface Booking {
  id: number;
  equipmentId: number;
  startsAt: string;
  endsAt: string;
  purpose: string;
  status: string;
}
interface Desk {
  demoAccess: boolean;
  role: string;
  equipment: Unit[];
  bookings: Booking[];
  occupancy: Pick<Booking, 'equipmentId' | 'startsAt' | 'endsAt'>[];
  qualifications: { training: string; validUntil: string }[];
}

@Component({
  selector: 'lab-desk',
  standalone: true,
  imports: [FormsModule, DatePipe],
  templateUrl: './desk.html',
})
class App {
  desk = signal<Desk | null>(null);
  message = signal('');
  busy = signal(false);
  role = 'researcher';
  password = '';
  unitId = 0;
  start = '';
  end = '';
  purpose = '';
  valid = '';
  notes: Record<number, string> = {};
  constructor() {
    void this.refresh();
  }
  async reload() {
    const res = await fetch('/api/desk', { cache: 'no-store' });
    if (!res.ok) throw Error('Could not load the booking desk.');
    const data: Desk = await res.json();
    if (this.desk()?.role !== data.role) {
      this.start = '';
      this.end = '';
      this.purpose = '';
      this.valid = '';
      this.notes = {};
      this.unitId = 0;
    }
    const available = data.equipment.filter((u) => data.role !== 'researcher' || !u.maintenance);
    if (!available.some((u) => u.id === this.unitId)) this.unitId = available[0]?.id ?? 0;
    this.desk.set(data);
  }
  refresh() {
    return this.act();
  }
  async act(path?: string, body?: object, success = '') {
    if (this.busy()) return false;
    this.busy.set(true);
    this.message.set('');
    try {
      if (path) {
        const res = await fetch('/api' + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const detail = await res.json().catch(() => ({}));
          throw Error(detail.detail || 'Request failed. Please try again.');
        }
      }
      await this.reload();
      this.message.set(success);
      return true;
    } catch (e) {
      this.message.set(e instanceof Error ? e.message : 'Could not reach the desk.');
      return false;
    } finally {
      this.busy.set(false);
    }
  }
  name(id: number) {
    return this.desk()?.equipment.find((u) => u.id === id)?.name;
  }
  login() {
    void this.act('/login', { role: this.role, password: this.password });
    this.password = '';
  }
  async reserve() {
    const start = new Date(this.start),
      end = new Date(this.end);
    if (!(start.getTime() > Date.now() && end > start)) {
      this.message.set('Choose a future start and an end after the start.');
      return;
    }
    if (!this.purpose.trim()) {
      this.message.set('Enter a purpose for the booking.');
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
      this.start = '';
      this.end = '';
    }
  }
  training() {
    void this.act(
      '/training',
      { equipmentId: this.unitId, validUntil: this.valid },
      'Training record saved.',
    );
  }
  decision(b: Booking, decision: 'approved' | 'declined') {
    void this.act('/bookings/' + b.id + '/decision', { decision }, 'Booking ' + decision + '.');
  }
  maintenance(u: Unit) {
    if (
      !u.maintenance &&
      !confirm('Taking this instrument out of service cancels current and upcoming bookings. Continue?')
    )
      return;
    void this.act(
      '/equipment/' + u.id + '/maintenance',
      { active: !u.maintenance, note: u.maintenance ? '' : this.notes[u.id] || '' },
      u.name + (u.maintenance ? ' returned to service.' : ' taken out of service.'),
    );
  }
}
bootstrapApplication(App, { providers: [provideZonelessChangeDetection()] }).catch(console.error);
