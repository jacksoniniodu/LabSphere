import {Component, provideZonelessChangeDetection, signal} from '@angular/core';
import {bootstrapApplication} from '@angular/platform-browser';
import {FormsModule} from '@angular/forms';
import {DatePipe} from '@angular/common';

interface Unit {id:number;name:string;category:string;location:string;training:string;description:string;maintenance:boolean;maintenanceNote:string}
interface Booking {id:number;equipmentId:number;startsAt:string;endsAt:string;purpose:string;status:string}
interface Desk {demoAccess:boolean;role:string;equipment:Unit[];bookings:Booking[];occupancy:Booking[];qualifications:{training:string;validUntil:string}[]}

@Component({
 selector:'lab-desk', standalone:true, imports:[FormsModule,DatePipe],
 template:`
<header><span>◈ &nbsp; LABSPHERE</span><button (click)="refresh()" [disabled]="busy()">Refresh desk</button></header>
<main><div class="intro"><div><small>RESEARCH OPERATIONS</small><h1>Equipment booking</h1><p>Reserve instruments, review training and coordinate maintenance.</p></div>
@if(desk()?.role==='guest'){<form (ngSubmit)="login()"><label>Workspace<select name="role" [(ngModel)]="role"><option>researcher</option><option>manager</option><option>technician</option></select></label>@if(!desk()?.demoAccess){<label>Password<input type="password" name="password" autocomplete="current-password" [(ngModel)]="password" required></label>}<button [disabled]="busy()">{{desk()?.demoAccess ? "Open demo role" : "Sign in"}}</button></form>}
@else if(desk()){<div class="account"><small>Signed in as</small><strong>{{desk()?.role}}</strong><button (click)="act('/logout',{})" [disabled]="busy()">Sign out</button></div>}</div>
@if(desk()?.demoAccess){<p class="message">Demo workspace for this browser. Switch roles to submit, approve or maintain bookings.</p>}
@if(message()){<p role="status" class="message">{{message()}}</p>}
@if(desk();as d){
<h2>Instruments</h2><section class="grid">@for(u of d.equipment;track u.id){<article><span class="state" [class.off]="u.maintenance">{{u.maintenance?'Maintenance':'In service'}}</span><small>{{u.category}}</small><h3>{{u.name}}</h3><p>{{u.description}}</p><dl><dt>Location</dt><dd>{{u.location}}</dd><dt>Training required</dt><dd>{{u.training}}</dd></dl>
@if(u.maintenance){<p>{{u.maintenanceNote}}</p>}
@if(d.role==='technician'){<form (ngSubmit)="maintenance(u)"><label>Maintenance note<input name="note" [(ngModel)]="notes[u.id]" maxlength="500" [required]="!u.maintenance"></label><button [disabled]="busy()">{{u.maintenance?'Return to service':'Take out of service'}}</button></form>}
</article>}</section>
@if(d.role==='researcher'){<h2>Request lab time</h2><form class="panel" (ngSubmit)="reserve()"><label>Instrument<select name="unit" [(ngModel)]="unitId">@for(u of d.equipment;track u.id){<option [ngValue]="u.id">{{u.name}}</option>}</select></label><label>Start (local)<input required name="start" type="datetime-local" [(ngModel)]="start"></label><label>End (local)<input required name="end" type="datetime-local" [(ngModel)]="end"></label><label>Purpose<input required name="purpose" maxlength="500" [(ngModel)]="purpose"></label><button [disabled]="busy()">Request booking</button></form>}
@if(d.role==='manager'){<h2>Researcher training</h2><form class="panel" (ngSubmit)="training()"><label>Instrument<select name="unit" [(ngModel)]="unitId">@for(u of d.equipment;track u.id){<option [ngValue]="u.id">{{u.name}}</option>}</select></label><label>Training valid through (UTC)<input required type="date" name="valid" [(ngModel)]="valid"></label><button [disabled]="busy()">Save qualification</button></form>}
@if(d.role!=='guest'){<details><summary>Training record</summary>@for(q of d.qualifications;track q.training){<p>{{q.training}} · valid through {{q.validUntil}} UTC</p>}</details>
<h2>Booking requests</h2>@for(b of d.bookings;track b.id){<div class="row"><div><strong>{{name(b.equipmentId)}}</strong><p>{{b.startsAt|date:'short'}} – {{b.endsAt|date:'short'}} · {{b.purpose}}</p></div><span>{{b.status}}</span>
@if(d.role==='manager' && b.status==='pending'){<button [disabled]="busy()" (click)="decision(b,'approved')">Approve</button><button [disabled]="busy()" (click)="decision(b,'declined')">Decline</button>}</div>}@empty{<p>No requests yet.</p>}}
@else{<h2>Approved reservations</h2>@for(b of d.occupancy;track $index){<div class="row">{{name(b.equipmentId)}} · {{b.startsAt|date:'short'}} – {{b.endsAt|date:'short'}}</div>}@empty{<p>No upcoming reservations.</p>}}}
</main>`
})
class App {
 desk=signal<Desk|null>(null); message=signal(''); busy=signal(false);
 role='researcher';password='';unitId=1;start='';end='';purpose='';valid='';notes:Record<number,string>={};
 constructor(){void this.refresh()}
 async reload(){const res=await fetch('/api/desk',{cache:'no-store'});if(!res.ok)throw Error('Could not load the booking desk.');this.desk.set(await res.json())}
 async refresh(){this.busy.set(true);try{await this.reload();this.message.set('')}catch(e){this.message.set(String(e))}finally{this.busy.set(false)}}
 async act(path:string,body:object){if(this.busy())return;this.busy.set(true);try{const res=await fetch('/api'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});if(!res.ok){const detail=await res.json().catch(()=>({}));throw Error(detail.detail||'Request failed.')}await this.reload();this.message.set('Desk updated.')}catch(e){this.message.set(String(e))}finally{this.busy.set(false)}}
 name(id:number){return this.desk()?.equipment.find(u=>u.id===id)?.name}
 login(){void this.act('/login',{role:this.role,password:this.password});this.password=''}
 reserve(){void this.act('/bookings',{equipmentId:this.unitId,startsAt:new Date(this.start).toISOString(),endsAt:new Date(this.end).toISOString(),purpose:this.purpose})}
 training(){void this.act('/training',{equipmentId:this.unitId,validUntil:this.valid})}
 decision(b:Booking,decision:string){void this.act('/bookings/'+b.id+'/decision',{decision})}
 maintenance(u:Unit){if(!u.maintenance && !confirm('Taking this instrument out of service cancels current and upcoming bookings. Continue?'))return;void this.act('/equipment/'+u.id+'/maintenance',{active:!u.maintenance,note:this.notes[u.id]||''})}
}
bootstrapApplication(App,{providers:[provideZonelessChangeDetection()]}).catch(console.error);
