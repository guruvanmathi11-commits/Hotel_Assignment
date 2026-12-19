import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiFetch } from '../api';

export const fetchHotels = createAsyncThunk('hotels/fetchHotels', async () => {
  return await apiFetch('/hotels');
});

export const createHotel = createAsyncThunk('hotels/createHotel', async (hotelData) => {
  const result = await apiFetch('/hotels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(hotelData),
  });
  return result.hotel;
});

export const editHotel = createAsyncThunk('hotels/editHotel', async ({ id, data }) => {
  const result = await apiFetch(`/hotels/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  return result.hotel;
});

export const removeHotel = createAsyncThunk('hotels/removeHotel', async (id) => {
  await apiFetch(`/hotels/${id}`, { method: 'DELETE' });
  return id;
});

const hotelSlice = createSlice({
  name: 'hotels',
  
initialState: {
  hotels: [
    {
      id: 1,
      name: 'Grand Palace Hotel',
      description: 'Luxury hotel with comfortable rooms.',
      price: 2500,
      latitude: 11.6643,
      longitude: 78.1460,
      image: '/images/hotel1.jpg',
      location: 'Salem, Tamil Nadu'
    },
    {
      id: 2,
      name: 'Ocean Pearl Resort',
      description: 'Beautiful resort with modern facilities.',
      price: 3500,
      latitude: 13.0827,
      longitude: 80.2707,
      image: '/images/hotel2.jpg.png',
      location: 'Chennai, Tamil Nadu'
    },
    {
      id: 3,
      name: 'Mountain View Hotel',
      description: 'Enjoy a peaceful mountain stay.',
      price: 3000,
      latitude: 11.4102,
      longitude: 76.6950,
      image: '/images/hotel3.png',
      location: 'Ooty, Tamil Nadu'
    }
  ],
  loading: false,
  error: null,
},

  reducers: {
    clearHotelError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchHotels.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchHotels.fulfilled, (state, action) => {
        state.loading = false;
        state.hotels = action.payload;
      })
      .addCase(fetchHotels.rejected, (state, action) => {
        state.loading = false;
        state.error = action.error.message;
      })
      .addCase(createHotel.fulfilled, (state, action) => {
        state.hotels.push(action.payload);
      })
      .addCase(editHotel.fulfilled, (state, action) => {
        const index = state.hotels.findIndex((h) => h.id === action.payload.id);
        if (index !== -1) {
          state.hotels[index] = action.payload;
        }
      })
      .addCase(removeHotel.fulfilled, (state, action) => {
        state.hotels = state.hotels.filter((h) => h.id !== action.payload);
      });
  },
});

export const { clearHotelError } = hotelSlice.actions;
export default hotelSlice.reducer;
