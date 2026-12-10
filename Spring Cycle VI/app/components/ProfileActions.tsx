import Link from "next/link"; 
import { canUseRole } from "../lib/access"; 
import { ProfileMenu } from "./ProfileMenu"; 
import { toggleFollow, toggleSavedCreator } from "../lib/actions"; 
import { creatorIsSaved } from "../lib/finish"; 
import { currentAccount } from "../lib/session"; 
import { accountForSession, readAccountById } from "../lib/writes"; 
export async function ProfileActions({ 
 mine, 
 accountId, 
 base, 
 following, 
 signedIn, 
}: { 
 mine: boolean; 
 accountId: number; 
 base: string; 
 following: boolean; 
 signedIn: boolean; 
}) { 
 if (mine) { 
 return ( 
 <div className="profile-actions"> 
 <Link className="button" href="/profile/edit">Edit profile</Link> 
 <ProfileMenu /> 
 </div> 
 ); 
 } 
 const signIn = `/sign-in?returnTo=${encodeURIComponent(base)}`; 
 const viewer = signedIn ? await currentAccount() : null; 
 const record = viewer && viewer.status === "active" ? await accountForSession(viewer) : null;  const target = viewer && canUseRole(viewer, "scout") && accountId > 0 ? await readAccountById(accountId) : null;  const canSave = Boolean(record && target?.role === "Creator"); 
 const savedCreator = canSave && record ? await creatorIsSaved(record.account_id, accountId) : false; 
 if (!signedIn) { 
 return ( 
 <div className="profile-actions"> 
 <Link className="button" href={signIn}>Follow</Link> 
 </div> 
 ); 
 } 
 return ( 
 <div className="profile-actions"> 
 <form action={toggleFollow}> 
 <input type="hidden" name="creatorId" value={accountId} /> 
 <input type="hidden" name="follow" value={following ? "no" : "yes"} /> 
 <input type="hidden" name="back" value={base} /> 
 <button className="button" type="submit">{following ? "Following" : "Follow"}</button>  </form> 
 {canSave ? ( 
 <form action={toggleSavedCreator}> 
 <input type="hidden" name="creatorId" value={accountId} /> 
 <input type="hidden" name="back" value={base} /> 
 <button className="button button-quiet" type="submit">{savedCreator ? "Saved" : "Save creator"}</button>  </form> 
 ) : null} 
 {accountId > 0 ? <Link className="button button-quiet" href={`/messages?with=${accountId}`}>Message</Link> : null}  </div> 
 ); 
}

app/components/ProfileMenu.tsx 
"use client"; 
import Link from "next/link"; 
import { useState } from "react"; 
export function ProfileMenu() { 
 const [open, setOpen] = useState(false); 
 return ( 
 <div className="profile-menu-wrap"> 
 <button 
 type="button" 
 className="profile-menu" 
 aria-expanded={open} 
 aria-label={open ? "Close profile menu" : "Open profile menu"}  onClick={() => setOpen((value) => !value)} 
 > 
 <span className="bars" aria-hidden="true"> 
 <span /> 
 <span /> 
 <span /> 
 </span> 
 </button> 
 {open ? ( 
 <div className="profile-menu-list"> 
 <Link href="/profile?shelf=archive" onClick={() => setOpen(false)}>Archive</Link>  <Link href="/settings" onClick={() => setOpen(false)}>Settings and activity</Link>  </div> 
 ) : null} 
 </div> 
 ); 
}
