/** Tracking position protocol v1: Firestore readTime as an exact, ordered
 * observation revision, never a client clock. Scope: one physical delivery. */
export const TRACKING_POSITION_REVISION=/^\d{12}\.\d{9}$/;
export function trackingPositionOccurredAt(revision:string):string {
 if(!TRACKING_POSITION_REVISION.test(revision))throw Error('TRACKING_POSITION_REVISION_INVALID');
 const [seconds,nanos]=revision.split('.').map(Number);
 if(seconds<=0||nanos<0||nanos>=1e9)throw Error('TRACKING_POSITION_REVISION_INVALID');
 return new Date(seconds*1000+Math.floor(nanos/1e6)).toISOString();
}
export function trackingPositionEventId(deliveryId:string,revision:string):string {
 return 'evt-v1__delivery.position_changed__'+encodeURIComponent(deliveryId)+'__position-v1-'+revision;
}
export type TrackingPositionState='unassigned'|'assigned'|'active'|'closed';

/** Presentation uses the observation clock, not the independent notification clock.
 * Malformed authority must never silently fall back to older geometry. */
export function trackingPositionObservedAt(revision:unknown,legacy:Date|null):Date|null {
 if(revision==null)return legacy;
 if(typeof revision!=="string")return null;
 try{return new Date(trackingPositionOccurredAt(revision));}catch{return null;}
}
