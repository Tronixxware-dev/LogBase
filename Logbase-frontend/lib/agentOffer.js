// What a LogBase Sales Agent can earn, in naira, as shown on the sign-up page and the agent pages.
// These numbers mirror the pay plan on the server (utils/agents.js there): change them in both places.

export const AGENT_OFFER = {
  newShop: { starter: 1000, business: 2000 }, // once per shop that pays and gets going
  renewalFrom: 10, // % of each later payment of the agent's shops, for 12 months (10% Sales Agent, 20% Senior, 30% Team Lead)
  renewalTo: 30,
  weekly: {
    bonus: 3000,
    field: { reach: 40, demos: 15, registrations: 8 },
    remote: { reach: 60, demos: 15, registrations: 8 },
  },
  milestones: [
    { shops: 35, amount: 20000 },
    { shops: 50, amount: 40000 },
  ],
  minWithdraw: 1000,
};

// What the first weekly target counts, in each way of working
export const REACH_LABEL = { field: 'Shops visited', remote: 'People reached' };
export const REACH_HELP = {
  field: 'Shops you walked into',
  remote: 'Calls, WhatsApp chats and messages to shop owners',
};
