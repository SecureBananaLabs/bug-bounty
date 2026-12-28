import React from 'react';
import { Card, Button } from '@packages/ui';
import { mockData } from '@apps/web/lib/mock';

const SettingsPage = () => {
  return (
    <div className='flex flex-col gap-4'>
      <Card title='Account'>
        <p>Status: {mockData.account.status}</p>
        <Button>Update Profile</Button>
      </Card>
      <Card title='Notifications'>
        <p>Status: {mockData.notifications.status}</p>
        <Button>Manage Preferences</Button>
      </Card>
      <Card title='Security'>
        <p>Status: {mockData.security.status}</p>
        <Button>Change Password</Button>
      </Card>
      <Card title='Payout/Billing'>
        <p>Status: {mockData.billing.status}</p>
        <Button>Update Preferences</Button>
      </Card>
    </div>
  );
};

export default SettingsPage;