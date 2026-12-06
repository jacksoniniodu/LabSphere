const teams = ['researcher', 'manager', 'technician'];
const instruments = [
  ['Fluorescence Microscope','Imaging','Optics Lab · B204','Fluorescence imaging','Inspect fluorescent samples and capture high-contrast images.'],
  ['Universal Testing Machine','Materials','Materials Lab · A106','Mechanical testing','Measure how a material responds to tension and compression.'],
  ['Environmental Chamber','Conditioning','Systems Lab · C112','Chamber operation','Run controlled temperature and humidity cycles on test specimens.']
];

export function newDesk(now = Date.now()) {
  return {
    role:'guest', next:1,
    equipment:instruments.map(([name,category,location,training,description],i) => ({
      id:i+1,name,category,location,training,description,maintenance:false,maintenanceNote:''
    })),
    bookings:[],
    qualifications:[{training:instruments[0][3],validUntil:new Date(now+365*86400000).toISOString().slice(0,10)}]
  };
}

export function project(d, now = Date.now()) {
  return {
    demoAccess:true,role:d.role,equipment:d.equipment,
    bookings:d.role==='guest'?[]:d.bookings,
    qualifications:d.role==='guest'?[]:d.qualifications,
    occupancy:d.bookings.filter(b=>b.status==='approved' && Date.parse(b.endsAt)>now)
      .map(({equipmentId,startsAt,endsAt})=>({equipmentId,startsAt,endsAt}))
  };
}

export function problem(status, message) { return Object.assign(new Error(message),{status}); }
function requireRole(d,role) {
  if(d.role!==role)throw problem(d.role==='guest'?401:403,'Choose the '+role+' role for this action.');
}
function unit(d,id) {
  const u=d.equipment.find(u=>u.id===id);
  if(!u)throw problem(404,'Instrument not found.');
  return u;
}

export function change(d, path, body, now = Date.now()) {
  if(!body || typeof body!=='object' || Array.isArray(body))throw problem(400,'Expected a JSON object.');
  if(path==='/api/login'){
    if(!teams.includes(body.role))throw problem(400,'Unknown role.');
    d.role=body.role;
  } else if(path==='/api/logout'){ d.role='guest'; }
  else if(path==='/api/bookings'){
    requireRole(d,'researcher');
    const u=unit(d,body.equipmentId);
    const start=Date.parse(body.startsAt),end=Date.parse(body.endsAt);
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<=now||end<=start||typeof body.purpose!=='string'||!body.purpose.trim()||body.purpose.length>500)
      throw problem(400,'Enter a future interval and a purpose of up to 500 characters.');
    if(u.maintenance)throw problem(409,'This instrument is under maintenance.');
    if(d.bookings.length>=150)throw problem(409,'This demo workspace has reached its 150-request limit.');
    d.bookings.unshift({id:d.next++,equipmentId:u.id,researcher:'researcher',startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),purpose:body.purpose.trim(),status:'pending'});
  } else if(path==='/api/training'){
    requireRole(d,'manager');
    const u=unit(d,body.equipmentId);
    const date=body.validUntil;
    if(typeof date!=='string'||!/^\d{4}-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)
      throw problem(400,'Enter a valid training expiry date.');
    d.qualifications=d.qualifications.filter(q=>q.training!==u.training);
    d.qualifications.push({training:u.training,validUntil:date});
  } else if(/^\/api\/bookings\/\d+\/decision$/.test(path)){
    requireRole(d,'manager');
    const booking=d.bookings.find(b=>b.id===Number(path.split('/')[3]));
    if(!booking)throw problem(404,'Booking not found.');
    if(booking.status!=='pending')throw problem(409,'The request has already been reviewed.');
    if(!['approved','declined'].includes(body.decision))throw problem(400,'Choose approve or decline.');
    if(body.decision==='approved'){
      const u=unit(d,booking.equipmentId);
      if(u.maintenance || Date.parse(booking.startsAt)<=now)throw problem(409,'This time or instrument is unavailable.');
      const through=new Date(Date.parse(booking.endsAt)-1).toISOString().slice(0,10);
      if(!d.qualifications.some(q=>q.training===u.training && q.validUntil>=through))throw problem(409,'Training must cover the entire reservation.');
      if(d.bookings.some(b=>b.equipmentId===u.id && b.status==='approved' && b.startsAt<booking.endsAt && b.endsAt>booking.startsAt))throw problem(409,'This slot overlaps an approved reservation.');
    }
    booking.status=body.decision;
  } else if(/^\/api\/equipment\/\d+\/maintenance$/.test(path)){
    requireRole(d,'technician');
    const u=unit(d,Number(path.split('/')[3]));
    if(typeof body.active!=='boolean'||typeof body.note!=='string'||body.note.length>500||(body.active&&!body.note.trim()))throw problem(400,'Enter a maintenance reason of up to 500 characters.');
    u.maintenance=body.active; u.maintenanceNote=body.note.trim();
    if(u.maintenance)for(const b of d.bookings)if(b.equipmentId===u.id && Date.parse(b.endsAt)>now && ['pending','approved'].includes(b.status))b.status='cancelled';
  } else throw problem(404,'Unknown endpoint.');
}
