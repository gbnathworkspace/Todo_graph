DeleteUser(string orderid, string emailId)

&#x09;

&#x09;Authorization:

&#x09;	- (super/order admin)token based/session based or both? \*\*



&#x09;~~Input Validation:~~

&#x09;	~~- validate emailid exist for the given orderid.~~





&#x09;-- \[In a Transcation] --

&#x09;Delete Tokens:

&#x09;	- Delete Tokens with status as 'Expired' alone or also 'Pass'? \*\*

&#x09;

&#x09;Delete Usage:

&#x09;	- Delete Active sessions? \*\*

&#x09;	- Delete InActive sessions? \*\*

&#x09;

&#x09;Delete Users:

&#x09;	- Delete UserDetails permanent.

&#x09;

&#x09;Delete Userlicenses:

&#x09;	- Delete the user across Orders/per orderid?\*\*

&#x09;

&#x09;~~Delete Organizations: - N/a.~~

&#x09;

&#x09;~~Delete DomainLicenses:  N/a.~~

&#x09;

&#x09;~~Delete Orders: - N/a.~~

&#x09;-- \[In a Transcation] --





: Delete ALL.



